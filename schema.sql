-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- PROFILES (Users)
create table profiles (
  id uuid references auth.users not null primary key,
  username text unique,
  avatar_url text,
  preferences jsonb default '{}'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- BOOKS (Canonical Data)
create table books (
  id uuid default uuid_generate_v4() primary key,
  open_library_id text unique, -- e.g. "OL123M"
  title text not null,
  cover_url text,
  page_count int,
  first_publish_year int,
  description text,
  authors jsonb default '[]'::jsonb, -- Store simple array of names for MVP ease
  places jsonb default '[]'::jsonb, -- Geographic context (e.g. ["London", "Japan"])
  created_at timestamp with time zone default timezone('utc'::text, now())
);

-- LIBRARY ITEMS (Book in a User's Library)
create table library_items (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  book_id uuid references books(id) on delete cascade not null,
  status text check (status in ('tbr', 'reading', 'read', 'dropped')) default 'tbr',
  is_favorite boolean default false,
  rating_10 numeric(4, 1), -- Normalized 0-10 rating
  created_at timestamp with time zone default timezone('utc'::text, now()),
  unique(user_id, book_id)
);

-- READING SESSIONS (The Logs)
create table reading_sessions (
  id uuid default uuid_generate_v4() primary key,
  library_item_id uuid references library_items(id) on delete cascade not null,
  started_at date,
  finished_at date,
  format text check (format in ('paper', 'ebook', 'audiobook')),
  company text check (company in ('solo', 'partner', 'group', 'family')),
  cost numeric(10, 2) default 0,
  rating numeric(4, 1), -- Rating specific to this session
  notes text,
  page_count_override int, -- In case edition differs
  created_at timestamp with time zone default timezone('utc'::text, now())
);

-- REVIEWS (Public/Social)
create table reviews (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  book_id uuid references books(id) on delete cascade not null,
  content text,
  is_spoiler boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now())
);

-- RLS Helpers
alter table profiles enable row level security;
alter table books enable row level security;
alter table library_items enable row level security;
alter table reading_sessions enable row level security;
alter table reviews enable row level security;

-- Policies (Simplified for MVP)
-- Profiles: Public read, Self update
create policy "Public profiles are viewable by everyone." on profiles for select using (true);
create policy "Users can insert their own profile." on profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile." on profiles for update using (auth.uid() = id);

-- Books: Public read, Authenticated insert (anyone can add a book to the system from OL)
create policy "Books are viewable by everyone." on books for select using (true);
create policy "Authenticated users can insert books." on books for insert with check (auth.role() = 'authenticated');

-- Library Items: Users can see own items (and potentially others if we add social later, for now let's make it public read for "social" aspect, but restrict writes)
create policy "Library items are viewable by everyone." on library_items for select using (true);
create policy "Users can insert their own library items." on library_items for insert with check (auth.uid() = user_id);
create policy "Users can update their own library items." on library_items for update using (auth.uid() = user_id);
create policy "Users can delete their own library items." on library_items for delete using (auth.uid() = user_id);

-- Reading Sessions: Same as Library Items
create policy "Sessions are viewable by everyone." on reading_sessions for select using (true);
create policy "Users can manage their own sessions." on reading_sessions for all using (
  exists (
    select 1 from library_items 
    where library_items.id = reading_sessions.library_item_id 
    and library_items.user_id = auth.uid()
  )
);

-- Handle User Creation
create or replace function public.handle_new_user() 
returns trigger as $$
begin
  insert into public.profiles (id, username, avatar_url)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url');
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
