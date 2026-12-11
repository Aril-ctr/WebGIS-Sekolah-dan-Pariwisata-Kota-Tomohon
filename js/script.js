if (localStorage.getItem("webgis-theme") === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
}

const map = L.map("map", { zoomControl: false }).setView([1.26521, 124.93668], 12);
L.control.zoom({ position: "bottomright" }).addTo(map);

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    crossOrigin: true
});
const esriStreet = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Tiles &copy; Esri",
    crossOrigin: true
});
const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Tiles &copy; Esri",
    crossOrigin: true
});
const terrain = L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenTopoMap",
    crossOrigin: true
});

osm.addTo(map);

const baseMaps = {
    "Street (OSM)": osm,
    "Esri Street": esriStreet,
    "Satellite (Esri)": satellite,
    "Terrain": terrain
};

let globalData = null;
let markersCluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 45
});

let kabupatenLayer = L.geoJSON(null, {
    style: { color: "#f97316", weight: 2.5, fillOpacity: 0.03 }
});

let kecamatanLayer = L.geoJSON(null, {
    style: { color: "#18181b", weight: 1.5, dashArray: "4,4", fillOpacity: 0 }
});

let bufferLayer = L.layerGroup().addTo(map);
let userMarker = null;
let myChart = null;
const markerLayers = [];

let searchFocusTimer = null;

map.addLayer(markersCluster);

const overlayMaps = {
    "Objek (Sekolah & Pariwisata)": markersCluster,
    "Batas Kabupaten/Kota": kabupatenLayer,
    "Batas Kecamatan": kecamatanLayer
};

L.control.layers(baseMaps, overlayMaps, {
    collapsed: true,
    position: "topright"
}).addTo(map);

const mapStatusEl = L.control({ position: "bottomleft" });
mapStatusEl.onAdd = function () {
    const div = L.DomUtil.create("div", "map-tile-status");
    div.style.cssText =
        "background:rgba(15,15,17,0.85);color:#fff;padding:4px 8px;border-radius:6px;font-size:11px;display:none;";
    div.textContent = "Memuat tile peta...";
    return div;
};
mapStatusEl.addTo(map);

function setTileStatus(text, show = true) {
    const el = document.querySelector(".map-tile-status");
    if (!el) return;
    el.textContent = text;
    el.style.display = show ? "block" : "none";
}

let tileFailCount = 0;
let switchedFallback = false;

[osm, esriStreet, satellite, terrain].forEach(layer => {
    layer.on("tileloadstart", () => {
        setTileStatus("Memuat peta...", true);
    });
    layer.on("load", () => {
        tileFailCount = 0;
        setTileStatus("", false);
    });
    layer.on("tileerror", () => {
        tileFailCount++;
        setTileStatus("Tile terblokir/lemot di jaringan HP. Mencoba basemap alternatif...", true);
        if (!switchedFallback && tileFailCount >= 4) {
            switchedFallback = true;
            if (map.hasLayer(osm)) {
                map.removeLayer(osm);
                esriStreet.addTo(map);
            } else if (!map.hasLayer(satellite)) {
                satellite.addTo(map);
            }
        }
    });
});

window.addEventListener("load", () => setTimeout(() => map.invalidateSize(), 200));
window.addEventListener("resize", () => setTimeout(() => map.invalidateSize(), 200));

[100, 400, 1000, 2000].forEach(ms => {
    setTimeout(() => map.invalidateSize(), ms);
});

fetch("data/batas_kabupaten.json")
    .then(res => res.json())
    .then(data => kabupatenLayer.addData(data))
    .catch(() => console.log("Batas kabupaten belum dimuat"));

fetch("data/batas_kecamatan.json")
    .then(res => res.json())
    .then(data => {
        kecamatanLayer.addData(data);

        const setKec = new Set();

        data.features.forEach(f => {
            const kec = f.properties?.KECAMATAN || f.properties?.Kecamatan;
            if (kec) setKec.add(kec);
        });

        const selectKec = document.getElementById("kecamatan-filter");

        Array.from(setKec).sort().forEach(kec => {
            const opt = document.createElement("option");
            opt.value = kec;
            opt.textContent = kec;
            selectKec.appendChild(opt);
        });

        if (globalData) updateMetrics(globalData);
    })
    .catch(() => console.log("Batas kecamatan belum dimuat"));

fetch("data/Data_Sekolah_Pariwisata.json")
    .then(res => {
        if (!res.ok) throw new Error("Gagal memuat Data_Sekolah_Pariwisata.json");
        return res.json();
    })
    .then(data => {
        globalData = data;

        renderMarkers(data);
        updateMetrics(data);
        initChart(data);

        const params = new URLSearchParams(window.location.search);
        const fokusNama = (params.get("fokus") || "").toLowerCase();

        const matched = fokusNama
            ? markerLayers.find(item => item.nama.toLowerCase() === fokusNama)
            : null;

        if (matched) {
            markersCluster.zoomToShowLayer(matched.layer, () => {
                map.setView(matched.layer.getLatLng(), 16);
                matched.layer.openPopup();
            });
        } else if (markersCluster.getLayers().length > 0) {
            map.fitBounds(markersCluster.getBounds(), { padding: [30, 30] });
        }

        setTimeout(() => map.invalidateSize(), 150);
    })
    .catch(err => console.error(err));

function renderMarkers(data, keyword = "", catFilter = "All", kecFilter = "All") {
    markersCluster.clearLayers();
    markerLayers.length = 0;

    const filtered = data.features.filter(f => {
        const p = f.properties || {};

        const nama = (p.NAMA_OBJ || p.Nama_Objek || "").toLowerCase();
        const kat = (p.KATEGORI || p.Kategori || "");
        const kec = (p.KECAMATAN || p.Kecamatan || "");

        const okSearch = nama.includes(keyword.toLowerCase());
        const okCat = catFilter === "All" || kat.toLowerCase() === catFilter.toLowerCase();
        const okKec = kecFilter === "All" || kec.toLowerCase() === kecFilter.toLowerCase();

        return okSearch && okCat && okKec;
    });

    const layer = L.geoJSON({
        type: "FeatureCollection",
        features: filtered
    }, {
        pointToLayer: (feature, latlng) => {
            const kat = (
                feature.properties?.KATEGORI ||
                feature.properties?.Kategori ||
                ""
            ).toLowerCase();

            const isSchool = kat.includes("sekolah");

            return L.circleMarker(latlng, {
                radius: 7.5,
                fillColor: isSchool ? "#ffffff" : "#f97316",
                color: "#0f0f11",
                weight: 2.2,
                opacity: 1,
                fillOpacity: 0.95
            });
        },

        onEachFeature: (feature, lyr) => {
            const p = feature.properties || {};

            const nama = p.NAMA_OBJ || p.Nama_Objek || "Tanpa Nama";
            const kat = p.KATEGORI || p.Kategori || "-";
            const sub = p.SUB_KAT || "-";
            const alamat = p.ALAMAT || "-";
            const desa = p.DESA_KEL || "-";
            const kec = p.KECAMATAN || p.Kecamatan || "-";
            const kab = p.KABUPATEN || "-";

            markerLayers.push({
                nama,
                layer: lyr
            });

            lyr.bindPopup(`
                <div style="min-width:210px;line-height:1.45;font-family:'Plus Jakarta Sans',sans-serif;">
                    <div style="display:inline-block;background:#f97316;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;margin-bottom:6px;">
                        ${kat}
                    </div>
                    <div style="font-weight:800;font-size:14px;color:#0f0f11;margin-bottom:6px;">${nama}</div>
                    <div style="font-size:12px;color:#3f3f46;">
                        <div><b>Subkategori:</b> ${sub}</div>
                        <div><b>Alamat:</b> ${alamat}</div>
                        <div><b>Desa/Kel.:</b> ${desa}</div>
                        <div><b>Kecamatan:</b> ${kec}</div>
                        <div><b>Kab./Kota:</b> ${kab}</div>
                    </div>
                </div>
            `);
        }
    });

    markersCluster.addLayer(layer);
}

// ==========================================
// PENCARIAN OTOMATIS MENUJU TITIK PETA
// ==========================================

function focusSearchResults() {
    if (markerLayers.length === 0) return;

    if (markerLayers.length === 1) {
        const matched = markerLayers[0];

        markersCluster.zoomToShowLayer(matched.layer, () => {
            map.setView(matched.layer.getLatLng(), 16);
            matched.layer.openPopup();
        });

    } else {
        const bounds = L.featureGroup(
            markerLayers.map(item => item.layer)
        ).getBounds();

        if (bounds.isValid()) {
            map.fitBounds(bounds, {
                padding: [50, 50],
                maxZoom: 15
            });
        }
    }
}

function updateMetrics(data) {
    let total = 0;
    let sekolah = 0;
    let pariwisata = 0;
    const hitungKec = {};

    data.features.forEach(f => {
        const p = f.properties || {};
        const kat = (p.KATEGORI || p.Kategori || "").toLowerCase();
        const kec = p.KECAMATAN || p.Kecamatan;

        total++;

        if (kat.includes("sekolah")) sekolah++;
        if (kat.includes("pariwisata") || kat.includes("wisata")) pariwisata++;

        if (kec) {
            hitungKec[kec] = (hitungKec[kec] || 0) + 1;
        }
    });

    const propSekolah = total > 0 ? Math.round((sekolah / total) * 100) : 0;
    const propPariwisata = total > 0 ? Math.round((pariwisata / total) * 100) : 0;

    const dropdownKecCount = Math.max(
        0,
        document.getElementById("kecamatan-filter").options.length - 1
    );

    const jmlKec = Math.max(
        Object.keys(hitungKec).length,
        dropdownKecCount
    );

    let terpadatNama = "-";
    let terpadatJumlah = 0;

    Object.entries(hitungKec).forEach(([namaKec, jml]) => {
        if (jml > terpadatJumlah) {
            terpadatJumlah = jml;
            terpadatNama = namaKec;
        }
    });

    document.getElementById("m-total").textContent = total;
    document.getElementById("m-sekolah").textContent = sekolah;
    document.getElementById("m-pariwisata").textContent = pariwisata;

    document.getElementById("m-prop-sekolah").textContent =
        `Proporsi ${propSekolah}%`;

    document.getElementById("m-prop-pariwisata").textContent =
        `Proporsi ${propPariwisata}%`;

    document.getElementById("m-kecamatan").textContent = jmlKec;

    document.getElementById("m-terpadat").textContent =
        terpadatJumlah > 0
            ? `Terpadat: ${terpadatNama} (${terpadatJumlah} objek)`
            : "Terpadat: -";
}

function initChart(data) {
    let sekolah = 0;
    let pariwisata = 0;

    data.features.forEach(f => {
        const kat = (
            f.properties?.KATEGORI ||
            f.properties?.Kategori ||
            ""
        ).toLowerCase();

        if (kat.includes("sekolah")) sekolah++;
        if (kat.includes("pariwisata") || kat.includes("wisata")) pariwisata++;
    });

    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const tickColor = isDark ? "#e4e4e7" : "#3f3f46";

    const ctx = document.getElementById("statChart").getContext("2d");

    if (myChart) myChart.destroy();

    myChart = new Chart(ctx, {
        type: "bar",

        data: {
            labels: ["Sekolah", "Pariwisata"],

            datasets: [{
                data: [sekolah, pariwisata],
                backgroundColor: ["#ffffff", "#f97316"],
                borderColor: ["#0f0f11", "#0f0f11"],
                borderWidth: 2,
                borderRadius: 6
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: { display: false }
            },

            scales: {
                x: {
                    ticks: {
                        color: tickColor,
                        font: { weight: "600" }
                    }
                },

                y: {
                    beginAtZero: true,

                    ticks: {
                        precision: 0,
                        color: tickColor
                    },

                    grid: {
                        color: isDark
                            ? "rgba(255,255,255,0.08)"
                            : "rgba(0,0,0,0.08)"
                    }
                }
            }
        }
    });
}

// ==========================================
// FILTER DAN PENCARIAN
// ==========================================

function applyFilters() {
    if (!globalData) return;

    const q = document.getElementById("search-input").value;
    const cat = document.getElementById("category-filter").value;
    const kec = document.getElementById("kecamatan-filter").value;

    renderMarkers(globalData, q, cat, kec);
}

// Ketika pengguna mengetik, marker difilter
// kemudian peta diarahkan menuju hasil pencarian.

document.getElementById("search-input").addEventListener("input", () => {
    applyFilters();

    clearTimeout(searchFocusTimer);

    const keyword = document.getElementById("search-input").value.trim();

    if (!keyword) return;

    // Menunggu pengguna selesai mengetik
    // agar peta tidak bergerak pada setiap huruf.

    searchFocusTimer = setTimeout(() => {
        focusSearchResults();
    }, 350);
});

// Tekan Enter untuk langsung menuju hasil pencarian.

document.getElementById("search-input").addEventListener("keydown", e => {
    if (e.key === "Enter") {
        clearTimeout(searchFocusTimer);
        applyFilters();

        if (document.getElementById("search-input").value.trim()) {
            focusSearchResults();
        }
    }
});

// Filter kategori dan kecamatan tetap bekerja seperti sebelumnya.

document.getElementById("category-filter").addEventListener("change", () => {
    clearTimeout(searchFocusTimer);
    applyFilters();
});

document.getElementById("kecamatan-filter").addEventListener("change", () => {
    clearTimeout(searchFocusTimer);
    applyFilters();
});

document.getElementById("buffer-radius").addEventListener("change", e => {
    const radius = parseInt(e.target.value, 10);

    bufferLayer.clearLayers();

    if (radius > 0 && userMarker) {
        const circle = L.circle(userMarker.getLatLng(), {
            radius,
            color: "#f97316",
            weight: 2,
            fillColor: "#f97316",
            fillOpacity: 0.16
        });

        bufferLayer.addLayer(circle);
        map.fitBounds(circle.getBounds());
    }
});

document.getElementById("btn-lokasi-saya").addEventListener("click", () => {
    if (!navigator.geolocation) {
        alert("Browser ini tidak mendukung fitur geolokasi.");
        return;
    }

    map.locate({
        setView: true,
        maxZoom: 15,
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000
    });
});

map.on("locationfound", e => {
    if (userMarker) map.removeLayer(userMarker);

    userMarker = L.circleMarker(e.latlng, {
        radius: 8,
        fillColor: "#f97316",
        color: "#0f0f11",
        weight: 2.5,
        fillOpacity: 1
    }).addTo(map).bindPopup("Lokasi Anda Saat Ini").openPopup();

    const radius = parseInt(
        document.getElementById("buffer-radius").value,
        10
    );

    if (radius > 0) {
        bufferLayer.clearLayers();

        const circle = L.circle(e.latlng, {
            radius,
            color: "#f97316",
            weight: 2,
            fillColor: "#f97316",
            fillOpacity: 0.16
        });

        bufferLayer.addLayer(circle);
    }
});

map.on("locationerror", err => {
    const rawMsg = err && err.message ? err.message : "";
    const detail = rawMsg ? ` (${rawMsg})` : "";

    if (rawMsg.includes("UserHandle")) {
        alert("Deteksi lokasi diblokir karena browser berjalan di mode Dual Apps / profil ganda Android. Buka halaman ini di browser utama HP.");
        return;
    }

    if (err && err.code === 1) {
        alert("Izin lokasi ditolak. Cek izin Lokasi aplikasi browser di Pengaturan HP." + detail);
    } else if (err && err.code === 3) {
        alert("Waktu deteksi lokasi habis. Coba keluar ruangan atau tekan lagi." + detail);
    } else {
        alert("Lokasi tidak dapat dideteksi. Pastikan GPS HP dan izin lokasi browser aktif." + detail);
    }
});

document.getElementById("btn-reset-zoom").addEventListener("click", () => {
    if (markersCluster.getLayers().length > 0) {
        map.fitBounds(markersCluster.getBounds(), {
            padding: [30, 30]
        });
    }
});

document.getElementById("toggle-sidebar-btn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");

    setTimeout(() => map.invalidateSize(), 300);
});

const darkBtn = document.getElementById("dark-mode-btn");

function syncMapThemeIcon() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";

    darkBtn.innerHTML = isDark
        ? '<i class="fa-solid fa-sun"></i> <span>Light</span>'
        : '<i class="fa-solid fa-moon"></i> <span>Dark</span>';
}

syncMapThemeIcon();

darkBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";

    if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("webgis-theme", "light");
    } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("webgis-theme", "dark");
    }

    syncMapThemeIcon();

    if (globalData) initChart(globalData);
});
