// Alamat aplikasi web Rekrutmen.gs (berakhiran /exec). Isi sesudah deploy.
let SERVER = 'https://script.google.com/macros/s/AKfycby6O-p9VKzBpRtEycLTMSPBdqgOPmNPwF6uVCt8GsTK5vHfNbcJQDxoj4V1d8nzf6F0Tg/exec';
const SIMPAN_MS = 5 * 60 * 1000, KUNCI_CACHE = 'karir-lowongan', MAKS_CV = 2 * 1024 * 1024;

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tanggal = s => (s ? new Date(s.slice(0, 10) + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
let lowongan = [], dipilih = null, idKirim = '';

async function panggil(isi) {
  if (!SERVER) throw new Error('Halaman ini belum disambungkan ke server.');
  let hasil;
  try {
    // text/plain supaya browser tidak mengirim preflight yang ditolak Apps Script.
    hasil = await (await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(isi), credentials: 'omit' })).json();
  } catch { throw new Error('Server sedang sibuk atau internet terputus. Coba lagi sebentar.'); }
  if (!hasil.ok) throw new Error(hasil.pesan || 'Permintaan ditolak.');
  return hasil;
}

const ikon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IKON_LOKASI = ikon('<path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>');
const IKON_TANGGAL = ikon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
const sisaHari = batas => {
  const n = Math.round((new Date(batas + 'T00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5);
  return n < 0 ? '' : n === 0 ? 'Ditutup hari ini' : `Ditutup dalam ${n} hari`;
};
const info = l => `<p class="redup">${esc(l.unit || '-')}</p>
  <div class="meta"><span class="cap">${esc(l.tipe)}</span><span class="baris">${IKON_LOKASI}${esc(l.lokasi)}</span>
  ${l.batas ? `<span class="baris">${IKON_TANGGAL}<span>Batas ${esc(tanggal(l.batas))}</span></span>${sisaHari(l.batas) ? `<b class="sisa">${sisaHari(l.batas)}</b>` : ''}` : ''}</div>`;

function gambarDaftar() {
  $('#jumlah').textContent = lowongan.length || '';
  $('#lowongan').classList.toggle('grid-lowongan--single', lowongan.length === 1);
  $('#lowongan').innerHTML = lowongan.length
    ? lowongan.map(l => `<article class="kartu"><div class="info"><h3>${esc(l.posisi)}</h3>${info(l)}${l.deskripsi ? `<p class="cuplikan">${esc(l.deskripsi)}</p>` : ''}</div><button type="button" data-lamar="${esc(l.id)}">Lihat Detail &amp; Lamar</button></article>`).join('')
    : '<p class="kartu">Saat ini belum ada lowongan aktif. Silakan pantau kembali secara berkala.</p>';
}

async function muat() {
  try {
    const simpanan = JSON.parse(localStorage.getItem(KUNCI_CACHE) || 'null');
    if (simpanan && Date.now() - simpanan.waktu < SIMPAN_MS) lowongan = simpanan.lowongan;
    else {
      lowongan = (await panggil({ aksi: 'getLowonganAktif' })).lowongan;
      localStorage.setItem(KUNCI_CACHE, JSON.stringify({ waktu: Date.now(), lowongan }));
    }
    gambarDaftar();
  } catch (err) {
    $('#lowongan').innerHTML = `<div class="kartu tengah"><p>${esc(err.message)}</p><button type="button" id="ulang">Coba lagi</button></div>`;
  }
}

function tampil(bagian) {
  ['daftar', 'detail', 'pra', 'berhasil'].forEach(x => { $('#' + x).hidden = x !== bagian; });
  window.scrollTo(0, 0);
}

function buka(id) {
  dipilih = lowongan.find(l => l.id === id);
  if (!dipilih) return;
  idKirim = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  $('#rincian').innerHTML = `<h2>${esc(dipilih.posisi)}</h2>${info(dipilih)}
    ${dipilih.deskripsi ? `<h3>Uraian pekerjaan</h3><p class="teks">${esc(dipilih.deskripsi)}</p>` : ''}
    ${dipilih.kualifikasi ? `<h3>Kualifikasi</h3><p class="teks">${esc(dipilih.kualifikasi)}</p>` : ''}`;
  $('#lamar').elements.posisi.value = dipilih.posisi;
  $('#lamar .galat').textContent = '';
  periksaBerkas();
  tampil('detail');
}

const keBase64 = file => new Promise((ok, gagal) => {
  const f = new FileReader();
  f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1));
  f.onerror = () => gagal(new Error('Berkas tidak bisa dibaca.'));
  f.readAsDataURL(file);
});

// Berkas diperiksa begitu dipilih, sebelum ada yang dikirim.
function periksaBerkas() {
  const file = $('#lamar').elements.cv.files[0], info = $('#berkas');
  info.classList.remove('salah');
  if (!file) { info.textContent = ''; return null; }
  const ukuran = file.size < 1048576 ? `${Math.ceil(file.size / 1024)} KB` : `${(file.size / 1048576).toFixed(1).replace('.', ',')} MB`;
  const salah = !/\.pdf$/i.test(file.name) ? 'Berkas harus PDF.' : file.size > MAKS_CV ? 'Ukuran berkas maksimal 2 MB.' : '';
  info.textContent = `${file.name} (${ukuran})${salah ? `: ${salah}` : ''}`;
  info.classList.toggle('salah', !!salah);
  return salah ? null : file;
}
$('#lamar').elements.cv.addEventListener('change', periksaBerkas);

const LABEL_ISIAN = { nama: 'Nama lengkap', hp: 'No. WhatsApp', email: 'Email', pendidikan: 'Pendidikan terakhir', cv: 'CV (PDF)', setuju: 'Persetujuan penggunaan data' };
$('#lamar').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, tombol = $('#kirim'), galat = form.querySelector('.galat'), el = form.elements;
  if (tombol.disabled) return;
  galat.textContent = '';
  const salah = [...el].find(x => x.willValidate && !x.checkValidity());
  if (salah) { galat.textContent = `${LABEL_ISIAN[salah.name] || 'Isian'} belum diisi dengan benar.`; salah.focus(); return; }
  const file = periksaBerkas();
  if (!file) { galat.textContent = 'Pilih berkas CV berformat PDF, maksimal 2 MB.'; return; }
  tombol.disabled = true;
  tombol.textContent = 'Mengirim berkas ke server...';
  try {
    const { kode } = await panggil({
      aksi: 'submitLamaran', idKirim, lowonganId: dipilih.id, nama: el.nama.value, hp: el.hp.value, email: el.email.value,
      pendidikan: el.pendidikan.value, pengalaman: el.pengalaman.value, strSip: el.strSip.value, setuju: el.setuju.checked, situs: el.situs.value,
      cvNama: file.name, cv: await keBase64(file),
    });
    $('#kode').textContent = kode;
    $('#salin').textContent = 'Salin Kode';
    form.reset();
    tampil('berhasil');
  } catch (err) {
    galat.textContent = err.message;
    localStorage.removeItem(KUNCI_CACHE); // lowongan mungkin sudah ditutup
  }
  tombol.disabled = false;
  tombol.textContent = 'Kirim Lamaran';
});

const LANGKAH = ['Baru', 'Screening', 'Wawancara', 'Hasil Akhir'];
const TAHAP_KE = { Baru: 0, 'Screening Berkas': 1, Wawancara: 2, Penawaran: 3, Diterima: 3, Ditolak: 3 };
let kunci = null; // kode + kontak dari Cek Status, dipakai lagi saat mengirim formulir
const KONFIRMASI = { hadir: 'Anda sudah mengonfirmasi akan hadir.', ulang: 'Permintaan jadwal ulang sudah terkirim. Tunggu kabar dari HRD.' };
// Nominal gaji tidak pernah ada di sini; dijelaskan lewat surat yang ditandatangani di rumah sakit.
function kartuTawaran(t) {
  const jadwal = t.jadwalTtd ? `${tanggal(t.jadwalTtd)}, pukul ${t.jadwalTtd.slice(11).replace(':', '.')} WIB` : 'menunggu kabar dari HRD';
  const baris = [['Status kerja', [t.statusKerja, t.lama].filter(Boolean).join(', ')], ['Tanggal mulai', tanggal(t.mulai)], ['Tanda tangan di rumah sakit', jadwal], ['Jawab sebelum', tanggal(t.batas)]];
  return `<div class="tawaran">${baris.filter(b => b[1]).map(([k, v]) => `<p><span class="redup">${k}</span><br><b>${esc(v)}</b></p>`).join('')}
    <p class="redup">Rincian gaji dijelaskan di surat penawaran saat tanda tangan.</p>
    ${t.jawaban === 'terima' ? '<p><b>Anda sudah menerima penawaran ini. Sampai jumpa di rumah sakit.</b></p>'
      : t.jawaban === 'tolak' ? '<p><b>Anda menolak penawaran ini. Terima kasih sudah mengabari.</b></p>'
      : t.bolehJawab ? '<div class="pilihan"><button type="button" data-jawab="terima">Terima penawaran</button><button type="button" class="pinggir" data-jawab="tolak">Tolak</button></div><p class="galat" role="alert"></p>'
      : '<p><b>Batas waktu menjawab sudah lewat. Hubungi HRD.</b></p>'}</div>`;
}
async function jawabPenawaran(tombol) {
  const jawab = tombol.dataset.jawab, semua = [...tombol.parentElement.children], galat = $('#hasil .tawaran .galat');
  if (!confirm(jawab === 'terima' ? 'Terima penawaran ini? Jawaban tidak bisa diubah sendiri.' : 'Tolak penawaran ini? Jawaban tidak bisa diubah sendiri.')) return;
  semua.forEach(b => { b.disabled = true; });
  galat.textContent = '';
  try {
    const { penawaran } = await panggil({ aksi: 'jawabPenawaran', kode: kunci.kode, kontak: kunci.kontak, jawab });
    $('#hasil .tawaran').outerHTML = kartuTawaran(penawaran);
  } catch (err) { galat.textContent = err.message; semua.forEach(b => { b.disabled = false; }); }
}
function gambarHasil(h) {
  const ke = TAHAP_KE[h.status] ?? 0;
  const jadwal = h.jadwalWawancara ? `<p>Jadwal wawancara: <b>${esc(tanggal(h.jadwalWawancara))}, pukul ${esc(h.jadwalWawancara.slice(11).replace(':', '.'))} WIB</b></p>` : '';
  $('#hasil').innerHTML = `<p class="redup">${esc(h.kode)} · ${esc(h.posisi)}</p>
    <ol class="langkah">${LANGKAH.map((x, i) => `<li class="${i <= ke ? 'lewat' : ''}" ${i === ke ? 'aria-current="step"' : ''}>${x}</li>`).join('')}</ol>
    <h3>Status: ${esc(h.status === 'Screening Berkas' ? 'Screening' : h.status === 'Ditolak' ? 'Belum dapat dilanjutkan' : h.status)}</h3>${jadwal}
    ${h.status === 'Wawancara' ? `${h.konfirmasi ? `<p><b>${KONFIRMASI[h.konfirmasi]}</b></p>` : '<p>Isi formulir pra-wawancara dan konfirmasi kehadiran Anda.</p>'}
      <div class="pilihan"><button type="button" id="buka-pra">${h.konfirmasi ? 'Isi ulang formulir' : 'Isi formulir pra-wawancara'}</button></div>` : ''}
    ${h.penawaran ? kartuTawaran(h.penawaran) : ''}
    ${h.status === 'Ditolak' ? '<p>Terima kasih sudah melamar. Saat ini lamaran Anda belum dapat kami lanjutkan. Semoga sukses, dan silakan melamar kembali pada kesempatan lain.</p>' : ''}`;
  $('#hasil').hidden = false;
}

$('#cek').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, tombol = form.querySelector('button'), galat = form.querySelector('.galat');
  galat.textContent = '';
  $('#hasil').hidden = true;
  tombol.disabled = true;
  tombol.textContent = 'Memeriksa...';
  try {
    const isi = { kode: form.elements.kode.value, kontak: form.elements.kontak.value };
    const hasil = await panggil({ aksi: 'cekStatus', ...isi });
    // Formulir milik lamaran lain tidak boleh terbawa.
    if (kunci && kunci.kode !== hasil.kode) $('#isian').reset();
    kunci = { ...isi, kode: hasil.kode, info: `${hasil.kode} · ${hasil.posisi}` };
    gambarHasil(hasil);
  }
  catch (err) { galat.textContent = err.message; }
  tombol.disabled = false;
  tombol.textContent = 'Cek status';
});

$('#isian').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, el = form.elements, galat = form.querySelector('.galat'), tombol = [...form.querySelectorAll('button')];
  const hadir = e.submitter?.value !== 'ulang';
  galat.textContent = '';
  const salah = [...el].find(x => x.willValidate && !x.checkValidity());
  if (salah) { galat.textContent = `${salah.closest('label').firstChild.textContent.replace('*', '').trim()} belum diisi dengan benar.`; salah.focus(); return; }
  if (!hadir && !el.alasanUlang.value.trim()) { galat.textContent = 'Tulis alasan dan usulan waktu untuk jadwal ulang.'; el.alasanUlang.focus(); return; }
  const nilai = k => el[k].value.trim();
  const isian = Object.fromEntries(['tempatLahir', 'tglLahir', 'alamat', 'institusi', 'jurusan', 'tahunLulus', 'ipk', 'strNomor', 'strBerlaku', 'pelatihan', 'mulai'].map(k => [k, nilai(k)]));
  isian.pengalaman = [1, 2, 3].map(n => Object.fromEntries(['tempat', 'jabatan', 'dari', 'sampai', 'alasan'].map(k => [k, nilai(k + n)])));
  isian.malam = el.malam.checked;
  isian.libur = el.libur.checked;
  tombol.forEach(b => { b.disabled = true; });
  galat.textContent = '';
  try {
    await panggil({ aksi: 'isiPraWawancara', kode: kunci.kode, kontak: kunci.kontak, isian, hadir, alasan: nilai('alasanUlang') });
    form.reset();
    $('#hasil').hidden = true;
    tampil('daftar');
    alert(`Formulir terkirim. ${KONFIRMASI[hadir ? 'hadir' : 'ulang']}`);
  } catch (err) { galat.textContent = err.message; }
  tombol.forEach(b => { b.disabled = false; });
});

document.addEventListener('click', e => {
  if (e.target.id === 'buka-pra') { $('#jendela-cek').close(); $('#pra-info').textContent = kunci.info; tampil('pra'); }
  if (e.target.dataset.jawab) jawabPenawaran(e.target);
  const lamar = e.target.closest('[data-lamar]');
  if (lamar) buka(lamar.dataset.lamar);
  if (e.target.id === 'ulang') muat();
});
$('#buka-cek').onclick = () => $('#jendela-cek').showModal();
$('#tutup-cek').onclick = () => $('#jendela-cek').close();
$('#batal-pra').onclick = $('#kembali').onclick = $('#lagi').onclick = () => tampil('daftar');
$('#salin').onclick = () => navigator.clipboard.writeText($('#kode').textContent).then(() => { $('#salin').textContent = 'Tersalin'; });
muat();
