/**
 * Valentina's Secrets - Main Application Logic
 */

// Supabase Configuration is handled in supabase.js
let sb;

// State
const state = {
    user: null,
    currentBook: null,
    library: [],
    search: {
        query: '',
        page: 1,
        isLoading: false,
        hasMore: true
    }
};

// DOM Elements
const authView = document.getElementById('auth-view');
const mainLayout = document.getElementById('main-layout');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const views = document.querySelectorAll('.main-view');
const navLinks = document.querySelectorAll('.nav-links li');

// Initialize
function init() {
    // Check if Supabase keys are defined from supabase.js
    if (typeof SUPABASE_URL === 'undefined' || typeof SUPABASE_ANON_KEY === 'undefined') {
        alert('Supabase configuration missing. Check js/supabase.js');
        return;
    }

    if (SUPABASE_URL.includes('YOUR_SUPABASE')) {
        alert('Please configure JS/SUPABASE.JS with your actual Supabase URL and Key.');
        return;
    }

    try {
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (e) {
        console.error("Supabase init error:", e);
        alert('Failed to initialize Supabase client.');
        return;
    }

    setupEventListeners();
    checkSession();
}

function setupEventListeners() {
    // Auth Toggle
    document.getElementById('show-register').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('login-form').parentElement.classList.add('hidden');
        document.getElementById('register-container').classList.remove('hidden');
    });

    document.getElementById('show-login').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('register-container').classList.add('hidden');
        document.getElementById('login-form').parentElement.classList.remove('hidden');
    });

    // Forms
    loginForm.addEventListener('submit', handleLogin);
    registerForm.addEventListener('submit', handleRegister);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // Navigation
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            const viewName = link.dataset.view;
            switchView(viewName);
        });
    });

    // Search
    document.getElementById('search-btn').addEventListener('click', searchBooks);
    document.getElementById('book-search-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') searchBooks();
    });

    // Modals
    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
        });
    });

    document.getElementById('add-to-lib-btn').addEventListener('click', addToLibrary);
    document.getElementById('log-session-form').addEventListener('submit', handleLogSession);

    // Shuffle & Moods
    const shuffleBtn = document.getElementById('shuffle-btn');
    if (shuffleBtn) shuffleBtn.addEventListener('click', handleShuffle);

    document.querySelectorAll('.mood-card').forEach(card => {
        card.addEventListener('click', () => {
            const query = card.dataset.query;
            document.getElementById('book-search-input').value = query.split(' ')[0].replace('subject:', '').replace('_', ' '); // Simple visual
            searchBooks(query);
        });
    });

    // Content Scroll (Infinite Scroll)
    const contentArea = document.querySelector('.content-area');
    contentArea.addEventListener('scroll', () => {
        const { scrollTop, scrollHeight, clientHeight } = contentArea;

        // If near bottom (100px buffer) and in search view
        if (scrollTop + clientHeight >= scrollHeight - 100) {
            const searchView = document.getElementById('search-view');
            if (!searchView.classList.contains('hidden')) {
                // If we have a query and not loading
                if (state.search.query && !state.search.isLoading && state.search.hasMore) {
                    state.search.page++;
                    searchBooks(state.search.query, true); // true = append
                }
            }
        }
    });

    // Library Filters
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // 1. UI Active State
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // 2. Filter Grid
            const filter = btn.dataset.filter;
            const cards = document.querySelectorAll('#library-grid .book-card');

            cards.forEach(card => {
                if (filter === 'all' || card.dataset.status === filter) {
                    card.classList.remove('hidden');
                } else {
                    card.classList.add('hidden');
                }
            });
        });
    });
}

// --- Auth ---

async function checkSession() {
    const { data: { session } } = await sb.auth.getSession();
    if (session) {
        state.user = session.user;
        updateUIAuth(true);
        loadDashboard();
    } else {
        updateUIAuth(false);
    }

    sb.auth.onAuthStateChange((_event, session) => {
        if (session) {
            state.user = session.user;
            updateUIAuth(true);
            loadDashboard();
        } else {
            state.user = null;
            updateUIAuth(false);
        }
    });
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
}

async function handleRegister(e) {
    e.preventDefault();
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const username = document.getElementById('reg-username').value;

    const { error } = await sb.auth.signUp({
        email,
        password,
        options: {
            data: { full_name: username }
        }
    });

    if (error) alert(error.message);
    else alert('Registration successful! Please check your email.');
}

async function handleLogout() {
    await sb.auth.signOut();
}

function updateUIAuth(isAuthenticated) {
    if (isAuthenticated) {
        authView.classList.add('hidden');
        mainLayout.classList.remove('hidden');
        if (state.user) {
            document.getElementById('user-greeting').textContent = state.user.user_metadata.full_name || 'Lector';
        }
    } else {
        authView.classList.remove('hidden');
        mainLayout.classList.add('hidden');
    }
}

// --- Navigation ---

function switchView(viewName) {
    if (!viewName) return;

    const targetLink = document.querySelector(`[data-view="${viewName}"]`);
    const targetSection = document.getElementById(`${viewName}-view`);

    if (!targetLink || !targetSection) {
        console.warn(`View ${viewName} not found`);
        return;
    }

    // Nav Active State
    navLinks.forEach(l => l.classList.remove('active'));
    targetLink.classList.add('active');

    // Section Visibility
    views.forEach(v => v.classList.add('hidden'));
    targetSection.classList.remove('hidden');

    // Trigger Loaders
    if (viewName === 'library') loadLibrary();
    if (viewName === 'profile') loadProfile();
    if (viewName === 'search') loadRecommendations();
    if (viewName === 'journal') loadJournal();
    if (viewName === 'map') initMap();
}

// --- Features ---

// Feature: Journal
async function loadJournal() {
    const container = document.getElementById('journal-feed');
    container.innerHTML = '<p>Cargando diario...</p>';

    const { data: sessions, error } = await sb
        .from('reading_sessions')
        .select(`
            id,
            started_at,
            finished_at,
            rating,
            notes,
            format,
            library_items (
                books (
                    title,
                    cover_url,
                    authors
                )
            )
        `)
        .eq('library_items.user_id', state.user.id) // Implicit check via RLS usually, but good to be explicit if table links allow
        .order('finished_at', { ascending: false });

    if (error) {
        console.error("Journal Error:", error);
        container.innerHTML = '<p>Error cargando el diario.</p>';
        return;
    }

    container.innerHTML = '';

    // Filter out nulls if inner join failed (e.g. library item deleted)
    const validSessions = sessions.filter(s => s.library_items && s.library_items.books);

    if (validSessions.length === 0) {
        container.innerHTML = '<div class="empty-state">No hay entradas en el diario. ¡Registra una lectura desde tu biblioteca!</div>';
        return;
    }

    validSessions.forEach(session => {
        const book = session.library_items.books;
        const dateStr = new Date(session.finished_at).toLocaleDateString();
        const imgSrc = book.cover_url || 'https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';

        const entry = document.createElement('div');
        entry.className = 'journal-entry';

        entry.innerHTML = `
            <img src="${imgSrc}" class="entry-cover" alt="${book.title}"
                 onerror="this.onerror=null;this.src='https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';">
            <div class="entry-content">
                <div class="entry-header">
                    <span class="entry-date"><i class="fa-regular fa-calendar"></i> ${dateStr}</span>
                    ${session.rating ? `<span class="entry-rating"><i class="fa-solid fa-star"></i> ${session.rating}</span>` : ''}
                </div>
                <h3 class="entry-book-title">${book.title}</h3>
                <p class="entry-book-author">${book.authors ? book.authors[0] : ''}</p>
                
                ${session.notes ? `<div class="entry-notes">"${session.notes}"</div>` : ''}
                
                <div style="margin-top:10px; font-size: 0.8rem; color: var(--text-secondary);">
                    <span style="margin-right:10px;"><i class="fa-solid fa-book-open"></i> ${session.format || 'N/A'}</span>
                </div>
            </div>
        `;
        container.appendChild(entry);
    });
}


async function loadProfile() {
    if (!state.user) return;

    document.getElementById('profile-name').textContent = state.user.user_metadata.full_name || 'Usuario';
    document.getElementById('profile-email').textContent = state.user.email;
    document.getElementById('profile-joined').textContent = new Date(state.user.created_at).toLocaleDateString();

    // Calculate Favorite Genre (Simple Author proxy for now)
    // In a real app we'd fetch genres from OpenLibrary, but we only stored Authors.
    // So let's show "Top Author" instead of Genre for now.
    const { data } = await sb.from('library_items').select('books(authors)').limit(100);
    if (data && data.length > 0) {
        const counts = {};
        data.forEach(i => {
            const auths = i.books?.authors || [];
            auths.forEach(a => counts[a] = (counts[a] || 0) + 1);
        });
        const topAuthor = Object.entries(counts).sort(([, a], [, b]) => b - a)[0];
        document.getElementById('profile-fave-genre').textContent = topAuthor ? topAuthor[0] : 'N/A';
        // Note: Label says "Género Favorito" in HTML, let's keep it as is or change HTML. 
        // Changing the HTML label via JS to be accurate
        document.querySelector('#profile-view h3:nth-child(1)').textContent = "Miembro Desde"; // Re-ensure
        document.querySelector('#profile-view .stat-card:nth-child(2) h3').textContent = "Autor Favorito";
    }
}


// Feature: Recommendations
async function loadRecommendations() {
    const resultsContainer = document.getElementById('search-results');
    const searchInput = document.getElementById('book-search-input');

    // Don't reload if user has already searched or results exist (unless empty/error)
    if (searchInput.value || (resultsContainer.children.length > 0 && !resultsContainer.querySelector('p'))) return;

    resultsContainer.innerHTML = '<p>Cargando sugerencias personalizadas...</p>';

    // 1. Get User's Authors
    const { data: items } = await sb
        .from('library_items')
        .select('books(authors)')
        .eq('user_id', state.user.id)
        .limit(50);

    let query = '';
    let reason = '';

    const authors = new Set();
    if (items) {
        items.forEach(i => {
            const auths = i.books?.authors || [];
            auths.forEach(a => authors.add(a));
        });
    }

    if (authors.size > 0) {
        // Pick random author
        const authorArray = Array.from(authors);
        const randomAuthor = authorArray[Math.floor(Math.random() * authorArray.length)];
        query = `author:${randomAuthor}`;
        reason = `Porque leíste a <strong>${randomAuthor}</strong>`;
    } else {
        // Fallback for new users
        const fallbacks = ['subject:magic', 'subject:thriller', 'subject:love', 'subject:history'];
        const randomSubject = fallbacks[Math.floor(Math.random() * fallbacks.length)];
        query = randomSubject;
        reason = 'Sugerencias populares para empezar';
    }

    // Set State for Infinite Scroll to pick up
    state.search.query = query;
    state.search.page = 1;
    state.search.hasMore = true;
    state.search.isLoading = false;

    // Reuse search logic but customize display
    try {
        // We use a slightly modified search to ensure variety (random page maybe?)
        // For OpenLibrary, API doesn't support random param easily, but we can just fetch.
        // Also enforcing Spanish language for recommendations
        const response = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&language=spa&limit=6`);
        const data = await response.json();

        if (data.docs.length === 0) {
            resultsContainer.innerHTML = '<p>No encontramos recomendaciones exactas hoy. ¡Prueba el buscador!</p>';
            return;
        }

        resultsContainer.innerHTML = `<div style="grid-column: 1 / -1; margin-bottom: 10px; color: var(--accent-secondary); font-size: 0.9rem;">${reason}</div>`;

        data.docs.forEach(book => {
            // Exclude if already in library? (Optimization for later)

            const coverUrl = book.cover_i
                ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`
                : 'https://placehold.co/150x200?text=No+Cover';

            const card = document.createElement('div');
            card.className = 'book-card';
            card.innerHTML = `
                <img src="${coverUrl}" class="book-cover" alt="${book.title}">
                <div class="book-info">
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author_name ? book.author_name[0] : 'Unknown'}</p>
                </div>
            `;
            card.addEventListener('click', () => openBookModal(book, coverUrl));
            resultsContainer.appendChild(card);
        });

    } catch (e) {
        console.error(e);
        resultsContainer.innerHTML = '<p>No pudimos cargar recomendaciones.</p>';
    }
}


// 1. Search (Open Library)
async function searchBooks(queryOverride = null, isAppend = false) {
    let query = queryOverride;

    // If not appending, it's a new search
    if (!isAppend) {
        // If passed as event object, query is null
        if (typeof queryOverride === 'object') query = null;

        if (!query) {
            query = document.getElementById('book-search-input').value;
        }

        if (!query) return;

        // Reset State
        state.search.query = query;
        state.search.page = 1;
        state.search.hasMore = true;
        state.search.isLoading = false;

        document.getElementById('search-results').innerHTML = '<p>Buscando...</p>';
    }

    if (state.search.isLoading || !state.search.hasMore) return;

    state.search.isLoading = true;
    const resultsContainer = document.getElementById('search-results');

    // If appending, add a small loader at bottom
    let loadingIndicator = null;
    if (isAppend) {
        loadingIndicator = document.createElement('div');
        loadingIndicator.innerHTML = '<p style="text-align:center; width:100%;">Cargando más...</p>';
        resultsContainer.appendChild(loadingIndicator);
    }

    try {
        // Fetch
        const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(state.search.query)}&language=spa&limit=12&page=${state.search.page}`;

        const response = await fetch(searchUrl);
        const data = await response.json();

        // Clear "Buscando..." or loader
        if (!isAppend) resultsContainer.innerHTML = '';
        if (loadingIndicator) loadingIndicator.remove();

        if (data.docs.length === 0) {
            state.search.hasMore = false;
            if (!isAppend) resultsContainer.innerHTML = '<p>No se encontraron libros.</p>';
            return;
        }

        data.docs.forEach(book => {
            const coverUrl = book.cover_i
                ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`
                : 'https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';

            const card = document.createElement('div');
            card.className = 'book-card';
            card.innerHTML = `
                <img src="${coverUrl}" class="book-cover" alt="${book.title}" onerror="this.onerror=null;this.src='https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';">
                <div class="book-info">
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author_name ? book.author_name[0] : 'Unknown'}</p>
                </div>
            `;
            card.addEventListener('click', () => openBookModal(book, coverUrl));
            resultsContainer.appendChild(card);
        });

    } catch (err) {
        console.error(err);
        if (!isAppend) resultsContainer.innerHTML = '<p>Error buscando libros.</p>';
        if (loadingIndicator) loadingIndicator.remove();
    } finally {
        state.search.isLoading = false;
    }
}

function openBookModal(bookApiData, coverUrl) {
    const modal = document.getElementById('book-modal');
    state.currentBook = {
        title: bookApiData.title,
        open_library_id: bookApiData.key, // /works/OL123...
        cover_url: coverUrl,
        author_name: bookApiData.author_name ? bookApiData.author_name[0] : 'Unknown',
        first_publish_year: bookApiData.first_publish_year,
        page_count: bookApiData.number_of_pages_median || 0,
        places: bookApiData.place || [] // Capture places
    };

    document.getElementById('modal-title').textContent = state.currentBook.title;
    document.getElementById('modal-author').textContent = state.currentBook.author_name;
    document.getElementById('modal-cover').src = state.currentBook.cover_url;
    document.getElementById('modal-pages').textContent = `${state.currentBook.page_count} pgs`;
    document.getElementById('modal-year').textContent = state.currentBook.first_publish_year;

    // Show places hint if any
    const modalDesc = document.getElementById('modal-desc');
    if (state.currentBook.places.length > 0) {
        modalDesc.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> Ambientada en: ${state.currentBook.places.slice(0, 3).join(', ')}`;
    } else {
        modalDesc.textContent = "Descripción no disponible."; // Placeholder
    }

    modal.classList.remove('hidden');
}

// 2. Add to Library
async function addToLibrary() {
    if (!state.user || !state.currentBook) return;

    const status = document.getElementById('modal-status-select').value;
    const btn = document.getElementById('add-to-lib-btn');
    btn.textContent = 'Guardando...';
    btn.disabled = true;

    try {
        // 1. Ensure Book exists in 'books' table
        // We use Upsert based on open_library_id to avoid dupes
        const { data: bookData, error: bookError } = await sb
            .from('books')
            .upsert({
                open_library_id: state.currentBook.open_library_id,
                title: state.currentBook.title,
                cover_url: state.currentBook.cover_url,
                page_count: state.currentBook.page_count,
                first_publish_year: state.currentBook.first_publish_year,
                authors: [state.currentBook.author_name],
                places: state.currentBook.places
            }, { onConflict: 'open_library_id' })
            .select()
            .single();

        if (bookError) throw bookError;

        // 2. Add to 'library_items'
        const { error: libError } = await sb
            .from('library_items')
            .insert({
                user_id: state.user.id,
                book_id: bookData.id,
                status: status
            });

        if (libError) {
            if (libError.code === '23505') alert('Este libro ya está en tu biblioteca.');
            else throw libError;
        } else {
            alert('Libro guardado!');
            document.getElementById('book-modal').classList.add('hidden');
        }

    } catch (err) {
        console.error(err);
        alert('Error guardando libro.');
    } finally {
        btn.textContent = 'Guardar en Biblioteca';
        btn.disabled = false;
    }
}

// 3. Load Library
async function loadLibrary() {
    const grid = document.getElementById('library-grid');
    grid.innerHTML = '<p>Cargando...</p>';

    const { data, error } = await sb
        .from('library_items')
        .select(`
            id,
            status,
            books (
                title,
                cover_url,
                authors
            )
        `)
        .eq('user_id', state.user.id);

    if (error) {
        console.error(error);
        return;
    }

    grid.innerHTML = '';
    if (data.length === 0) {
        grid.innerHTML = '<div class="empty-state">Tu biblioteca está vacía.</div>';
        return;
    }

    data.forEach(item => {
        const book = item.books;
        const card = document.createElement('div');
        card.className = 'book-card';

        // Cover & Status
        const coverDiv = document.createElement('div');
        coverDiv.style.position = 'relative';

        // Use placeholder if null, plus onerror handler
        const imgSrc = book.cover_url || 'https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';

        coverDiv.innerHTML = `
            <img src="${imgSrc}" class="book-cover" alt="${book.title}" 
                 onerror="this.onerror=null;this.src='https://placehold.co/150x240/1e293b/ec4899?text=SIN+PORTADA';">
            <div style="position:absolute;top:5px;right:5px;background:var(--accent-primary);padding:2px 8px;border-radius:4px;font-size:0.7rem;color:white;font-weight:bold;">
                ${item.status === 'wishlist' ? 'COMPRAR' : item.status.toUpperCase()}
            </div>
        `;
        card.appendChild(coverDiv);

        // Add data-status attribute for filtering
        card.dataset.status = item.status;

        // Info
        const infoDiv = document.createElement('div');
        infoDiv.className = 'book-info';
        infoDiv.innerHTML = `
            <h3 class="book-title">${book.title}</h3>
            <p class="book-author">${book.authors ? book.authors[0] : 'Unknown'}</p>
        `;
        card.appendChild(infoDiv);

        // Action Button
        const btn = document.createElement('button');
        btn.className = 'btn-primary';
        btn.style.width = '100%';
        btn.style.marginTop = '10px';
        btn.style.fontSize = '0.8rem';
        btn.textContent = 'Registrar Lectura';
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openLogModal(item.id, book.title); // item.id is library_item_id
        });

        const actionsDiv = document.createElement('div');
        actionsDiv.style.padding = '0 15px 15px 15px';
        actionsDiv.appendChild(btn);
        card.appendChild(actionsDiv);

        grid.appendChild(card);
    });
}



// Feature: Shuffle (Random Book from TBR)
async function handleShuffle() {
    // Force refresh content first to be sure
    // Or just query DB directly which is better
    const { data, error } = await sb
        .from('library_items')
        .select(`
            id,
            status,
            books (
                 title,
                 cover_url,
                 authors,
                 page_count,
                 first_publish_year,
                 open_library_id
            )
        `)
        .eq('user_id', state.user.id)
        .eq('status', 'tbr'); // Only "Por Leer"

    if (error) {
        console.error(error);
        alert('Error al barajar libros.');
        return;
    }

    if (!data || data.length === 0) {
        alert('¡No tienes libros "Por Leer" para sortear! Agrega algunos primero.');
        return;
    }

    // Pick Random
    const randomItem = data[Math.floor(Math.random() * data.length)];
    const book = randomItem.books;

    // Open Modal (Adapt structure to match openBookModal expectations)
    // openBookModal expects { title, key, author_name: [], ... }
    const bookAdapter = {
        title: book.title,
        key: book.open_library_id,
        author_name: book.authors,
        first_publish_year: book.first_publish_year,
        number_of_pages_median: book.page_count
    };

    openBookModal(bookAdapter, book.cover_url);

    // Set status select to existing status
    setTimeout(() => {
        document.getElementById('modal-status-select').value = randomItem.status;
        // Optionally disable 'Add to Library' since it's already in library, 
        // or change it to "Update". For now let's leave as is, upsert handles it.
        const btn = document.getElementById('add-to-lib-btn');
        btn.textContent = "Actualizar Estado";
    }, 100);
}

// 5. Logging Session
function openLogModal(libraryItemId, bookTitle) {
    const modal = document.getElementById('log-session-modal');
    document.getElementById('log-book-id').value = libraryItemId;
    document.querySelector('#log-session-modal h2').textContent = `Registrar: ${bookTitle}`;

    // Set default dates
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('log-finish-date').value = today;

    modal.classList.remove('hidden');
}

async function handleLogSession(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.textContent;
    btn.textContent = 'Guardando...';
    btn.disabled = true;

    const libId = document.getElementById('log-book-id').value;
    const rating = document.getElementById('log-rating').value;
    const format = document.getElementById('log-format').value;
    const company = document.getElementById('log-company').value;
    const cost = document.getElementById('log-cost').value || 0;
    const start = document.getElementById('log-start-date').value || null;
    const finish = document.getElementById('log-finish-date').value;
    const notes = document.getElementById('log-notes').value;

    try {
        // 1. Insert Session
        const { error: sessionError } = await sb
            .from('reading_sessions')
            .insert({
                library_item_id: libId,
                started_at: start,
                finished_at: finish,
                format: format,
                company: company,
                cost: cost,
                notes: notes
            });

        if (sessionError) throw sessionError;

        // 2. Update Library Item (Rating + Status -> Read)
        const { error: itemError } = await sb
            .from('library_items')
            .update({
                status: 'read',
                rating_10: rating,
                is_favorite: rating >= 9 // Auto-favorite high rated books
            })
            .eq('id', libId);

        if (itemError) throw itemError;

        alert('Lectura registrada con éxito!');
        document.getElementById('log-session-modal').classList.add('hidden');
        document.getElementById('log-session-form').reset();
        loadLibrary(); // Refresh UI
        loadDashboard();

    } catch (err) {
        console.error(err);
        alert('Error registrando lectura: ' + err.message);
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

// 4. Dashboard Stats
async function loadDashboard() {
    if (typeof refreshStats === 'function') {
        await refreshStats();
    } else {
        console.warn('Stats module not loaded');
    }
}

// Start
document.addEventListener('DOMContentLoaded', init);
