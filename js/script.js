// 1. Inisialisasi Peta & Basemap Ganda
const map = L.map("map", { zoomControl: false }).setView([1.26521, 124.93668], 12);
L.control.zoom({ position: 'bottomright' }).addTo(map);

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OSM contributors" });
const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles &copy; Esri" });
const terrain = L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { attribution: "Map data: &copy; OpenTopoMap" });

osm.addTo(map);

const baseMaps = {
    "Street (OSM)": osm,
    "Satellite (Esri)": satellite,
    "Terrain": terrain
};

// Variabel Global
let globalData = null;
let markersCluster = L.markerClusterGroup();
let kabupatenLayer = L.geoJSON(null, { style: { color: "#ef4444", weight: 2, fillOpacity: 0 } });
let kecamatanLayer = L.geoJSON(null, { style: { color: "#8b5cf6", weight: 1, fillOpacity: 0 } });
let bufferLayer = L.layerGroup().addTo(map);
let userMarker = null;
let myChart = null;

// Layer Control
let overlayMaps = {
    "Objek (Sekolah & Pariwisata)": markersCluster,
    "Batas Kabupaten": kabupatenLayer,
    "Batas Kecamatan": kecamatanLayer
};
L.control.layers(baseMaps, overlayMaps, {
    collapsed: true,  // Ini kuncinya: true berarti tertutup rapi jadi tombol ikon, terbuka saat disentuh/kursor mendekat
    position: 'topright'
}).addTo(map);

// 2. Fetch Data Batas Wilayah & Utama
fetch("data/batas_kabupaten.json")
    .then(res => res.json())
    .then(data => kabupatenLayer.addData(data))
    .catch(err => console.log("Batas kab tidak ada"));

fetch("data/batas_kecamatan.json")
    .then(res => res.json())
    .then(data => {
        kecamatanLayer.addData(data);
        // Isi dropdown filter kecamatan otomatis
        let kecamatanSet = new Set();
        data.features.forEach(f => {
            if(f.properties.KECAMATAN) kecamatanSet.add(f.properties.KECAMATAN);
        });
        let selectKec = document.getElementById("kecamatan-filter");
        kecamatanSet.forEach(kec => {
            let opt = document.createElement("option");
            opt.value = kec;
            opt.textContent = kec;
            selectKec.appendChild(opt);
        });
    })
    .catch(err => console.log("Batas kec tidak ada"));

// Fetch Data Utama Sekolah & Pariwisata
fetch("data/Data_Sekolah_Pariwisata.json")
    .then(res => res.json())
    .then(data => {
        globalData = data;
        renderMapAndData(data);
        updateStatistics(data);
        initChart(data);
        map.fitBounds(markersCluster.getBounds());
    })
    .catch(err => console.error("Gagal memuat data utama:", err));

// 3. Render Peta dengan Filter & Marker Clustering
function renderMapAndData(data, searchKeyword = "", catFilter = "All", kecFilter = "All") {
    markersCluster.clearLayers();

    let filteredFeatures = data.features.filter(feature => {
        let p = feature.properties;
        let namaObj = (p.NAMA_OBJ || "").toLowerCase();
        let kategori = p.KATEGORI || "";
        let kecamatan = p.KECAMATAN || "";

        let matchSearch = namaObj.includes(searchKeyword.toLowerCase());
        let matchCat = (catFilter === "All" || kategori === catFilter);
        let matchKec = (kecFilter === "All" || kecamatan === kecFilter);

        return matchSearch && matchCat && matchKec;
    });

    let geoJsonFiltered = {
        type: "FeatureCollection",
        features: filteredFeatures
    };

    let layer = L.geoJSON(geoJsonFiltered, {
        pointToLayer: function(feature, latlng) {
            let color = feature.properties.KATEGORI === "Sekolah" ? "#2563eb" : "#f97316";
            return L.circleMarker(latlng, {
                radius: 7,
                fillColor: color,
                color: "#fff",
                weight: 1,
                fillOpacity: 0.9
            });
        },
        onEachFeature: function(feature, layer) {
            let p = feature.properties;
            layer.bindPopup(`
                <div style="font-size:0.9rem;">
                    <h3 style="margin-bottom:5px; color:#1e3a8a;">${p.NAMA_OBJ || "Tanpa Nama"}</h3>
                    <p><strong>Kategori:</strong> ${p.KATEGORI || "-"}</p>
                    <p><strong>Subkategori:</strong> ${p.SUB_KAT || "-"}</p>
                    <p><strong>Alamat:</strong> ${p.ALAMAT || "-"}</p>
                    <p><strong>Kecamatan:</strong> ${p.KECAMATAN || "-"}</p>
                </div>
            `);
        }
    });

    markersCluster.addLayer(layer);
}

// 4. Update Statistik Kartu
function updateStatistics(data) {
    let jmlSekolah = 0;
    let jmlPariwisata = 0;

    data.features.forEach(f => {
        if (f.properties.KATEGORI === "Sekolah") jmlSekolah++;
        if (f.properties.KATEGORI === "Pariwisata") jmlPariwisata++;
    });

    document.getElementById("stat-sekolah").textContent = jmlSekolah;
    document.getElementById("stat-pariwisata").textContent = jmlPariwisata;
}

// 5. Inisialisasi Grafik Chart.js
function initChart(data) {
    let jmlSekolah = 0;
    let jmlPariwisata = 0;
    data.features.forEach(f => {
        if (f.properties.KATEGORI === "Sekolah") jmlSekolah++;
        if (f.properties.KATEGORI === "Pariwisata") jmlPariwisata++;
    });

    const ctx = document.getElementById('statChart').getContext('2d');
    myChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Sekolah', 'Pariwisata'],
            datasets: [{
                label: 'Jumlah',
                data: [jmlSekolah, jmlPariwisata],
                backgroundColor: ['#2563eb', '#f97316'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });
}

// 6. Event Listeners untuk Filter & Search
document.getElementById("search-input").addEventListener("input", triggerFilter);
document.getElementById("category-filter").addEventListener("change", triggerFilter);
document.getElementById("kecamatan-filter").addEventListener("change", triggerFilter);

function triggerFilter() {
    let keyword = document.getElementById("search-input").value;
    let cat = document.getElementById("category-filter").value;
    let kec = document.getElementById("kecamatan-filter").value;
    if (globalData) {
        renderMapAndData(globalData, keyword, cat, kec);
    }
}

// 7. Analisis Buffer Radius
document.getElementById("buffer-radius").addEventListener("change", function(e) {
    let radius = parseInt(e.target.value);
    bufferLayer.clearLayers();

    if (radius > 0 && userMarker) {
        let latlng = userMarker.getLatLng();
        let circle = L.circle(latlng, {
            radius: radius,
            color: '#2563eb',
            fillColor: '#3b82f6',
            fillOpacity: 0.15
        });
        bufferLayer.addLayer(circle);
        map.fitBounds(circle.getBounds());
    }
});

// 8. Geolocation (Lokasi Saya)
document.getElementById("btn-lokasi-saya").addEventListener("click", function() {
    map.locate({setView: true, maxZoom: 15});
});

map.on('locationfound', function(e) {
    if (userMarker) map.removeLayer(userMarker);
    userMarker = L.marker(e.latlng, {
        icon: L.divIcon({
            className: 'custom-user-icon',
            html: '<div style="background:#ef4444; width:14px; height:14px; border:2px solid white; border-radius:50%; box-shadow:0 0 5px rgba(0,0,0,0.5);"></div>'
        })
    }).addTo(map).bindPopup("Lokasi Anda saat ini").openPopup();
});

map.on('locationerror', function(e) {
    alert("Tidak dapat mendeteksi lokasi Anda.");
});

// 9. Tombol Reset Zoom
document.getElementById("btn-reset-zoom").addEventListener("click", function() {
    if (markersCluster.getLayers().length > 0) {
        map.fitBounds(markersCluster.getBounds());
    }
});

// 10. Fitur Dark Mode Toggle
const darkModeBtn = document.getElementById("dark-mode-btn");
darkModeBtn.addEventListener("click", function() {
    let currentTheme = document.documentElement.getAttribute("data-theme");
    if (currentTheme === "dark") {
        document.documentElement.removeAttribute("data-theme");
        darkModeBtn.innerHTML = '<i class="fa-solid fa-moon"></i> Dark Mode';
    } else {
        document.documentElement.setAttribute("data-theme", "dark");
        darkModeBtn.innerHTML = '<i class="fa-solid fa-sun"></i> Light Mode';
    }
});