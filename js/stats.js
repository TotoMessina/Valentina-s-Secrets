/**
 * BookWise - Statistics Module
 * Handles data aggregation and Chart.js rendering
 */

let charts = {
    dna: null,
    activity: null,
    ratings: null,
    years: null
};

// Main function to refresh all stats
async function refreshStats() {
    if (!state.user) return;

    // 1. Fetch Data
    // We need: Reading Sessions (for dates, cost) & Library Items (for ratings, book details)

    // Fetch Sessions (Reads)
    const { data: sessions, error: sessionError } = await sb
        .from('reading_sessions')
        .select('*, library_items(rating_10, books(title, page_count, authors))')
        .order('finished_at', { ascending: false });

    if (sessionError) {
        console.error("Stats Error:", sessionError);
        return;
    }

    // Fetch All Library Items (for TBR/Reading counts context if needed, but mainly for Ratings)
    const { data: libItems, error: libError } = await sb
        .from('library_items')
        .select('rating_10, status');

    if (libError) return;

    // 2. Aggregate KPIs
    const totalBooksRead = sessions.length; // Count sessions as "reads" (supporting re-reads)

    const totalPages = sessions.reduce((sum, session) => {
        // Use override if present, else book page count
        const pages = session.page_count_override || (session.library_items?.books?.page_count || 0);
        return sum + pages;
    }, 0);

    const totalCost = sessions.reduce((sum, session) => sum + (session.cost || 0), 0);

    // Filter ratings that exist (not null)
    const ratings = libItems.filter(i => i.rating_10 !== null).map(i => i.rating_10);
    const avgRating = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : 0;

    // Update DOM KPIs
    document.getElementById('stat-books-read').textContent = totalBooksRead;
    document.getElementById('stat-pages').textContent = totalPages.toLocaleString();
    document.getElementById('stat-cost').textContent = `$${totalCost.toFixed(2)}`;
    document.getElementById('stat-avg-rating').textContent = avgRating;

    // 3. Render Charts
    renderDNAChart(sessions);
    renderActivityChart(sessions);
    renderYearsChart(sessions);
    renderRatingsChart(ratings);
}

// Chart 1: DNA (Top Authors)
function renderDNAChart(sessions) {
    const authorCounts = {};
    sessions.forEach(s => {
        const authors = s.library_items?.books?.authors || [];
        authors.forEach(auth => {
            authorCounts[auth] = (authorCounts[auth] || 0) + 1;
        });
    });

    // Sort and take top 5
    const sortedAuthors = Object.entries(authorCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 6); // Top 6

    const ctx = document.getElementById('chart-dna');
    if (!ctx) return;

    if (charts.dna) charts.dna.destroy();

    charts.dna = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: sortedAuthors.map(([name]) => name),
            datasets: [{
                label: 'Frecuencia',
                data: sortedAuthors.map(([, count]) => count),
                backgroundColor: 'rgba(236, 72, 153, 0.2)', // Pink 500 0.2
                borderColor: 'rgba(236, 72, 153, 1)', // Pink 500
                borderWidth: 2,
                pointBackgroundColor: '#fff'
            }]
        },
        options: {
            scales: {
                r: {
                    angleLines: { color: 'rgba(255,255,255,0.1)' },
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    pointLabels: { color: '#94a3b8' },
                    ticks: { display: false }
                }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// Chart 2: Activity (Books per Month)
function renderActivityChart(sessions) {
    const months = {};
    // Init last 6 months
    for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const key = d.toLocaleString('es', { month: 'short' });
        months[key] = 0;
    }

    sessions.forEach(s => {
        if (!s.finished_at) return;
        const d = new Date(s.finished_at);
        // Simple check if within range (approx)
        const now = new Date();
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(now.getMonth() - 6);

        if (d >= sixMonthsAgo) {
            const key = d.toLocaleString('es', { month: 'short' });
            if (months.hasOwnProperty(key)) months[key]++;
        }
    });

    const ctx = document.getElementById('chart-activity');
    if (!ctx) return;

    if (charts.activity) charts.activity.destroy();

    charts.activity = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(months),
            datasets: [{
                label: 'Libros',
                data: Object.values(months),
                backgroundColor: 'rgba(244, 114, 182, 0.7)', // Pink 400
                borderRadius: 4
            }]
        },
        options: {
            scales: {
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { stepSize: 1 } },
                x: { grid: { display: false } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// Chart 3: Ratings Distribution
function renderRatingsChart(ratingsArray) {
    const buckets = { '0-2': 0, '3-4': 0, '5-6': 0, '7-8': 0, '9-10': 0 };

    ratingsArray.forEach(r => {
        if (r < 3) buckets['0-2']++;
        else if (r < 5) buckets['3-4']++;
        else if (r < 7) buckets['5-6']++;
        else if (r < 9) buckets['7-8']++;
        else buckets['9-10']++;
    });

    const ctx = document.getElementById('chart-ratings');
    if (!ctx) return;

    if (charts.ratings) charts.ratings.destroy();

    charts.ratings = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Object.keys(buckets),
            datasets: [{
                label: 'Libros',
                data: Object.values(buckets),
                borderColor: '#fb7185', // Rose 400
                backgroundColor: 'rgba(251, 113, 133, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            scales: {
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                x: { grid: { display: false } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// Chart 4: Years (Books per Year)
function renderYearsChart(sessions) {
    const years = {};

    sessions.forEach(s => {
        if (!s.finished_at) return;
        const y = new Date(s.finished_at).getFullYear();
        years[y] = (years[y] || 0) + 1;
    });

    // Sort years
    const sortedYears = Object.keys(years).sort();

    const ctx = document.getElementById('chart-years');
    if (!ctx) return;

    if (charts.years) charts.years.destroy();

    charts.years = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sortedYears,
            datasets: [{
                label: 'Libros',
                data: sortedYears.map(y => years[y]),
                backgroundColor: 'rgba(236, 72, 153, 0.8)', // Pink 500
                borderRadius: 4
            }]
        },
        options: {
            scales: {
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { stepSize: 1 } },
                x: { grid: { display: false } }
            },
            plugins: { legend: { display: false } }
        }
    });
}
