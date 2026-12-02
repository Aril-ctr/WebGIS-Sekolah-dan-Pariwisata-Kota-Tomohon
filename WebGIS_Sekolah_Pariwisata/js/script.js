// 1. Inisialisasi Peta (Sesuaikan koordinat pusat wilayah kelompokmu)
const map = L.map("map").setView([1.26521, 124.93668], 12);

// 2. Tambah Basemap OpenStreetMap
const osmBasemap = L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        attribution: "&copy; OpenStreetMap contributors"
    }
).addTo(map);

// Variabel penampung layer untuk filter & layer control
let schoolTourismLayer;
let geojsonDataGlobal = null;

// Fungsi menentukan warna marker berdasarkan kategori
function getMarkerColor(category) {
    if (category === "Sekolah") {
        return "#2563eb"; // Biru
    } else if (category === "Pariwisata") {
        return "#f97316"; // Oranye
    }
    return "#6b7280"; // Abu-abu default
}

// 3. Memuat Layer Batas Administrasi (Opsional)
const kabupatenLayer = L.geoJSON(null, {
    style: { color: "#ef4444", weight: 2, fillOpacity: 0 }
});

fetch("data/batas_kabupaten.json")
    .then(res => res.json())
    .then(data => kabupatenLayer.addData(data))
    .catch(err => console.log("Batas kabupaten tidak dimuat:", err));

const kecamatanLayer = L.geoJSON(null, {
    style: { color: "#8b5cf6", weight: 1, fillOpacity: 0 }
});

fetch("data/batas_kecamatan.json")
    .then(res => res.json())
    .then(data => kecamatanLayer.addData(data))
    .catch(err => console.log("Batas kecamatan tidak dimuat:", err));


// 4. // Memuat Data Utama Sekolah & Pariwisata
fetch("data/Data_Sekolah_Pariwisata.json") // Pastikan nama file ini SAMA PERSIS dengan file di folder data/
    .then(response => {
        if (!response.ok) {
            throw new Error("Gagal memuat file GeoJSON sekolah dan pariwisata");
        }
        return response.json();
    })
    .then(data => {
        geojsonDataGlobal = data;
        displayGeoJSON(data, "All");
        hitungStatistik(data);
        map.fitBounds(schoolTourismLayer.getBounds());
    })
    .catch(error => {
        console.error("Terjadi kesalahan:", error);
    });

// 5. Fungsi Menampilkan GeoJSON ke Peta dengan Filter
function displayGeoJSON(data, filterCategory) {
    if (schoolTourismLayer) {
        map.removeLayer(schoolTourismLayer);
    }

    schoolTourismLayer = L.geoJSON(data, {
        filter: function(feature) {
            if (filterCategory === "All") return true;
            return feature.properties.KATEGORI === filterCategory;
        },
        pointToLayer: function(feature, latlng) {
            const category = feature.properties.KATEGORI;
            return L.circleMarker(latlng, {
                radius: 7,
                fillColor: getMarkerColor(category),
                color: "#ffffff",
                weight: 1,
                fillOpacity: 0.9
            });
        },
        onEachFeature: function(feature, layer) {
            const p = feature.properties;
            layer.bindPopup(`
                <h3>${p.NAMA_OBJ || "Tanpa Nama"}</h3>
                <p><strong>Kategori:</strong> ${p.KATEGORI || "-"}</p>
                <p><strong>Subkategori:</strong> ${p.SUB_KAT || "-"}</p>
                <p><strong>Alamat:</strong> ${p.ALAMAT || "-"}</p>
                <p><strong>Desa/Kelurahan:</strong> ${p.DESA_KEL || "-"}</p>
                <p><strong>Kecamatan:</strong> ${p.KECAMATAN || "-"}</p>
                <p><strong>Kabupaten:</strong> ${p.KABUPATEN || "-"}</p>
            `);
        }
    });

    schoolTourismLayer.addTo(map);
}


// 6. Event Listener untuk Filter Kategori di Sidebar
document.getElementById("category-filter").addEventListener("change", function(e) {
    const selectedCategory = e.target.value;
    if (geojsonDataGlobal) {
        displayGeoJSON(geojsonDataGlobal, selectedCategory);
    }
});


// 7. Menghitung Informasi Statistik Jumlah Objek
function hitungStatistik(data) {
    let totalSekolah = 0;
    let totalPariwisata = 0;

    data.features.forEach(feature => {
        const kat = feature.properties.KATEGORI;
        if (kat === "Sekolah") totalSekolah++;
        if (kat === "Pariwisata") totalPariwisata++;
    });

    const infoDiv = document.getElementById("info-total");
    infoDiv.innerHTML = `
        <p>Jumlah Sekolah: <strong>${totalSekolah}</strong></p>
        <p>Jumlah Pariwisata: <strong>${totalPariwisata}</strong></p>
        <p>Total Objek: <strong>${totalSekolah + totalPariwisata}</strong></p>
    `;
}