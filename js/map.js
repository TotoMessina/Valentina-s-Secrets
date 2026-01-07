/**
 * BookWise - World Reading Map
 * Visualizes reading history on an interactive map.
 */

let mapInstance = null;

async function initMap() {
    if (mapInstance) return; // Already init

    // 1. Initialize Leaflet Map
    mapInstance = L.map('world-map').setView([20, 0], 2); // World view

    // 2. Add Tiles (CartoDB Dark Matter for theme consistency)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(mapInstance);

    // 3. Load Data
    await loadMapData();
}

const PLACE_COORDINATES = {
    // Simple dictionary for MVP. In a real app, use a Geocoding API or larger dataset.
    "United Kingdom": [55.3781, -3.4360],
    "England": [52.3555, -1.1743],
    "London": [51.5074, -0.1278],
    "France": [46.2276, 2.2137],
    "Paris": [48.8566, 2.3522],
    "United States": [37.0902, -95.7129],
    "New York": [40.7128, -74.0060],
    "Japan": [36.2048, 138.2529],
    "Tokyo": [35.6762, 139.6503],
    "Russia": [61.5240, 105.3188],
    "Spain": [40.4637, -3.7492],
    "Germany": [51.1657, 10.4515],
    "Italy": [41.8719, 12.5674],
    "China": [35.8617, 104.1954],
    "India": [20.5937, 78.9629],
    "Australia": [-25.2744, 133.7751],
    "Brazil": [-14.2350, -51.9253],
    "Argentina": [-38.4161, -63.6167],
    "Canada": [56.1304, -106.3468],
    "Mexico": [23.6345, -102.5528],
    "Colombia": [4.5709, -74.2973],
    "Middle Earth": [-40.9006, 174.8860] // New Zealand ;)
};

async function loadMapData() {
    if (!state.user) return;

    // Fetch Read Books with Places
    const { data: items, error } = await sb
        .from('library_items')
        .select(`
            status,
            books (
                title,
                places,
                cover_url
            )
        `)
        .eq('user_id', state.user.id)
        .eq('status', 'read');

    if (error || !items) return;

    const placesFound = {};

    items.forEach(item => {
        const book = item.books;
        if (book.places && Array.isArray(book.places)) {
            book.places.forEach(placeName => {
                // Try to find coordinate
                // Simple matching: Exact or Includes
                let coords = PLACE_COORDINATES[placeName];

                // Fallback: Check if placeName contains a key (e.g. "London, England" -> match "London")
                if (!coords) {
                    const knownKey = Object.keys(PLACE_COORDINATES).find(k => placeName.includes(k));
                    if (knownKey) coords = PLACE_COORDINATES[knownKey];
                }

                if (coords) {
                    if (!placesFound[placeName]) {
                        placesFound[placeName] = {
                            coords: coords,
                            books: []
                        };
                    }
                    placesFound[placeName].books.push(book.title);
                }
            });
        }
    });

    // Render Markers
    Object.keys(placesFound).forEach(placeName => {
        const data = placesFound[placeName];
        const bookList = data.books.map(t => `<li>${t}</li>`).join('');

        const popupContent = `
            <div style="font-family: var(--font-body); color: #333;">
                <h4 style="margin: 0 0 5px 0; color: var(--accent-primary);">${placeName}</h4>
                <p style="margin: 0 0 5px 0; font-size: 0.8rem;">Desbloqueado con:</p>
                <ul style="padding-left: 15px; margin: 0; font-size: 0.8rem;">${bookList}</ul>
            </div>
        `;

        L.marker(data.coords)
            .addTo(mapInstance)
            .bindPopup(popupContent);
    });
}
