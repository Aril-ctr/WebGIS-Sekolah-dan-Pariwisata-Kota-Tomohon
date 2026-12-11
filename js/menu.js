let allFeatures = [];
let menuChart = null;

if (localStorage.getItem("webgis-theme") === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
}

const darkBtn = document.getElementById("dark-mode-btn");
function syncThemeBtn() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    darkBtn.innerHTML = isDark
        ? '<i class="fa-solid fa-sun"></i> <span>Light</span>'
        : '<i class="fa-solid fa-moon"></i> <span>Dark</span>';
}
syncThemeBtn();

darkBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("webgis-theme", "light");
    } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("webgis-theme", "dark");
    }
    syncThemeBtn();
    if (allFeatures.length > 0) renderMenuChart(allFeatures);
});

fetch("data/Data_Sekolah_Pariwisata.json")
    .then(res => res.json())
    .then(data => {
        allFeatures = data.features || [];
        updateMenuMetrics(allFeatures);
        renderMenuChart(allFeatures);
        renderMenuRankingAndCompleteness(allFeatures);
        renderMenuTable();
    })
    .catch(err => console.error("Gagal memuat data:", err));

function updateMenuMetrics(feats) {
    const total = feats.length;
    let sekolah = 0;
    let pariwisata = 0;
    const perKec = {};

    feats.forEach(f => {
        const p = f.properties || {};
        const kat = (p.KATEGORI || p.Kategori || "").toLowerCase();
        const kec = p.KECAMATAN || p.Kecamatan;
        if (kat.includes("sekolah")) sekolah++;
        if (kat.includes("pariwisata") || kat.includes("wisata")) pariwisata++;
        if (kec) perKec[kec] = (perKec[kec] || 0) + 1;
    });

    const pctSch = total > 0 ? Math.round((sekolah / total) * 100) : 0;
    const pctPar = total > 0 ? Math.round((pariwisata / total) * 100) : 0;

    let topKec = "-";
    let topJml = 0;
    Object.entries(perKec).forEach(([k, v]) => {
        if (v > topJml) {
            topJml = v;
            topKec = k;
        }
    });

    document.getElementById("m-total").textContent = total;
    document.getElementById("m-sekolah").textContent = sekolah;
    document.getElementById("m-pariwisata").textContent = pariwisata;
    document.getElementById("m-prop-sekolah").textContent = `Proporsi ${pctSch}%`;
    document.getElementById("m-prop-pariwisata").textContent = `Proporsi ${pctPar}%`;
    document.getElementById("m-kecamatan").textContent = Object.keys(perKec).length;
    document.getElementById("m-terpadat").textContent =
        topJml > 0 ? `Terpadat: ${topKec} (${topJml} objek)` : "Terpadat: -";
}

function renderMenuChart(feats) {
    let sekolah = 0;
    let pariwisata = 0;
    feats.forEach(f => {
        const kat = (f.properties?.KATEGORI || f.properties?.Kategori || "").toLowerCase();
        if (kat.includes("sekolah")) sekolah++;
        if (kat.includes("pariwisata") || kat.includes("wisata")) pariwisata++;
    });

    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const tickColor = isDark ? "#e4e4e7" : "#3f3f46";
    const ctx = document.getElementById("statChart").getContext("2d");
    if (menuChart) menuChart.destroy();

    menuChart = new Chart(ctx, {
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
            plugins: { legend: { display: false } },
            scales: {
                x: { ticks: { color: tickColor, font: { weight: "600" } } },
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0, color: tickColor },
                    grid: { color: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)" }
                }
            }
        }
    });
}

function renderMenuRankingAndCompleteness(feats) {
    const total = feats.length;
    let lengkap = 0;
    const perKec = {};

    feats.forEach(f => {
        const p = f.properties || {};
        const nama = p.NAMA_OBJ || p.Nama_Objek;
        const kat = p.KATEGORI || p.Kategori;
        const kec = p.KECAMATAN || p.Kecamatan || "Tidak Tercatat";
        const coords = f.geometry?.coordinates;

        if (Array.isArray(coords) && coords.length >= 2 && nama && kat && kec !== "Tidak Tercatat") {
            lengkap++;
        }
        perKec[kec] = (perKec[kec] || 0) + 1;
    });

    const pct = total > 0 ? Math.round((lengkap / total) * 100) : 0;
    document.getElementById("data-completeness").innerHTML =
        `Atribut &amp; koordinat lengkap: <strong>${lengkap}/${total} objek (${pct}%)</strong>`;

    const sorted = Object.entries(perKec).sort((a, b) => b[1] - a[1]);
    document.getElementById("kecamatan-ranking").innerHTML = sorted.map(([nama, jml], idx) => `
        <div class="rank-item">
            <span><strong>#${idx + 1}</strong> ${nama}</span>
            <span class="rank-badge">${jml}</span>
        </div>
    `).join("");
}

function renderMenuTable() {
    const q = (document.getElementById("menu-search").value || "").toLowerCase();
    const cat = document.getElementById("menu-cat").value;

    const filtered = allFeatures.filter(f => {
        const p = f.properties || {};
        const nama = (p.NAMA_OBJ || p.Nama_Objek || "").toLowerCase();
        const kec = (p.KECAMATAN || p.Kecamatan || "").toLowerCase();
        const k = (p.KATEGORI || p.Kategori || "");

        const okText = nama.includes(q) || kec.includes(q);
        const okCat = cat === "All" || k.toLowerCase() === cat.toLowerCase();
        return okText && okCat;
    });

    document.getElementById("menu-count").textContent = filtered.length;
    const tbody = document.getElementById("menu-data-tbody");

    tbody.innerHTML = filtered.map((f, idx) => {
        const p = f.properties || {};
        const nama = p.NAMA_OBJ || p.Nama_Objek || "Tanpa Nama";
        const kat = p.KATEGORI || p.Kategori || "-";
        const sub = p.SUB_KAT || "-";
        const kec = p.KECAMATAN || p.Kecamatan || "-";
        const desa = p.DESA_KEL || "-";
        const alamat = p.ALAMAT || "-";
        const isSchool = kat.toLowerCase().includes("sekolah");
        const hrefPeta = `peta.html?fokus=${encodeURIComponent(nama)}`;

        return `
            <tr>
                <td>${idx + 1}</td>
                <td><strong>${nama}</strong></td>
                <td><span class="badge-kat ${isSchool ? "badge-school" : "badge-tourism"}">${kat}</span></td>
                <td>${sub}</td>
                <td>${kec}</td>
                <td>${desa}</td>
                <td>${alamat}</td>
                <td>
                    <a href="${hrefPeta}" class="btn-row-map">
                        <i class="fa-solid fa-map-location-dot"></i> Buka Peta
                    </a>
                </td>
            </tr>
        `;
    }).join("");
}

document.getElementById("menu-search").addEventListener("input", renderMenuTable);
document.getElementById("menu-cat").addEventListener("change", renderMenuTable);