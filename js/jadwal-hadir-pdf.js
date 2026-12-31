(function () {
    'use strict';

    var HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
    var BULAN_ID = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    var DEFAULT_KETENTUAN_JADWAL = [
        'Peserta didik wajib hadir di ruang ujian paling lambat 15 menit sebelum ujian dimulai.',
        'Peserta didik membawa alat tulis sendiri dan kartu peserta ujian selama pelaksanaan berlangsung.',
        'Dilarang bekerja sama, menyontek, atau membawa catatan yang tidak diizinkan selama ujian.',
        'Jika berhalangan hadir karena sakit atau keperluan mendesak, wali wajib melapor kepada panitia/wali kelas.',
        'Peserta didik yang terlambat hanya diperbolehkan mengikuti ujian sesuai sisa waktu yang tersedia.',
        'Ketentuan tambahan lainnya akan disampaikan oleh panitia ujian madrasah/sekolah.'
    ];

    var DEFAULT_KETERANGAN_HADIR = [
        'Dibuat rangkap sesuai kebutuhan panitia ujian, wali kelas, dan arsip madrasah.',
        'Pengawas ruang menyilang nama peserta yang tidak hadir dan mencatat alasannya pada kolom Ket.',
        'Kolom Nilai dapat diisi langsung oleh pengawas/korektor atau dicetak otomatis dari Data Nilai.'
    ];

    function esc(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getLocalTodayIso() {
        var now = new Date();
        return now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0');
    }

    function parseIsoDate(dateStr) {
        if (dateStr instanceof Date && !isNaN(dateStr.getTime())) return dateStr;
        var s = String(dateStr || '').trim();
        if (!s) return null;
        var mIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
        if (mIso) {
            var dt = new Date(parseInt(mIso[1], 10), parseInt(mIso[2], 10) - 1, parseInt(mIso[3], 10));
            return isNaN(dt.getTime()) ? null : dt;
        }
        var mDmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (mDmy) {
            var dt2 = new Date(parseInt(mDmy[3], 10), parseInt(mDmy[2], 10) - 1, parseInt(mDmy[1], 10));
            return isNaN(dt2.getTime()) ? null : dt2;
        }
        // Fallback untuk JS Date string (misal "Sat Jun 20 2026 00:00:00 GMT+0700")
        if (/GMT|UTC|^\w{3}\s+\w{3}\s+\d{1,2}\s+\d{4}/i.test(s)) {
            var dt3 = new Date(s);
            if (!isNaN(dt3.getTime())) return dt3;
        }
        return null;
    }

    function toIsoDateString(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return '';
        return dt.getFullYear() + '-' +
            String(dt.getMonth() + 1).padStart(2, '0') + '-' +
            String(dt.getDate()).padStart(2, '0');
    }

    function formatHariTanggalIndonesia(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return String(dateStr || '-');
        return HARI_ID[dt.getDay()] + ', ' + dt.getDate() + ' ' + BULAN_ID[dt.getMonth()] + ' ' + dt.getFullYear();
    }

    function formatHariOnly(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return '-';
        return HARI_ID[dt.getDay()];
    }

    function formatTanggalOnly(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return String(dateStr || '-');
        return String(dt.getDate()).padStart(2, '0') + ' ' + BULAN_ID[dt.getMonth()] + ' ' + dt.getFullYear();
    }

    function sanitizeHexColor(raw, fallback) {
        var s = String(raw || '').trim();
        return /^#[0-9a-fA-F]{3,6}$/.test(s) ? s : (fallback || '#70C8F5');
    }

    function buildSafeImgTag(src, className, fallbackSrc, extraStyle) {
        var s = String(src || '').trim();
        if (!s) return '';
        var isData = s.indexOf('data:') === 0;
        var isRelative = s.indexOf('./') === 0 || s.indexOf('/') === 0;
        var corsAttr = (!isData && !isRelative) ? ' crossorigin="anonymous"' : '';
        var styleAttr = extraStyle ? (' style="' + esc(extraStyle) + '"') : '';
        var onErr = fallbackSrc
            ? ' onerror="if(!this.dataset.fb){this.dataset.fb=\'1\';this.src=\'' + esc(fallbackSrc) + '\';}else{this.style.display=\'none\';}"'
            : ' onerror="this.style.display=\'none\'"';
        return '<img class="' + esc(className) + '" src="' + esc(s) + '" alt=""' + corsAttr + styleAttr + onErr + '>';
    }

    function getKategoriFullTitle(kategoriUjian) {
        var k = String(kategoriUjian || 'PAS').trim().toUpperCase();
        if (k === 'PTS' || k === 'UTS') return 'PENILAIAN TENGAH SEMESTER (PTS)';
        if (k === 'PAS' || k === 'UAS') return 'PENILAIAN AKHIR SEMESTER (PAS)';
        return 'UJIAN ' + k;
    }

    function getSemesterLabel(semester) {
        var s = String(semester || '1').trim().toLowerCase();
        if (s === '2' || s === 'genap') return 'GENAP';
        return 'GANJIL';
    }

    function getSemesterNumber(semester) {
        var s = String(semester || '1').trim().toLowerCase();
        return (s === '2' || s === 'genap') ? '2' : '1';
    }

    function resolveLembagaName(sekolah, instansiMeta, instansi) {
        var s = sekolah || {};
        var meta = instansiMeta || {};
        var isPonpes = String(instansi || 'PONPES').trim().toUpperCase() === 'PONPES';
        if (isPonpes) {
            return s.raportNamaPondok || s.namaMadrasah || meta.nama || meta.nama_instansi || 'PONDOK PESANTREN / MADRASAH';
        }
        return s.namaMadrasah || meta.nama || meta.nama_instansi || 'MADRASAH / SEKOLAH';
    }

    function getPimpinanInfo(sekolah, instansi) {
        var s = sekolah || {};
        var isPonpes = String(instansi || 'PONPES').trim().toUpperCase() === 'PONPES';
        var nama = (isPonpes ? (s.pimpinanPondokNama || s.kepalaSekolahNama) : (s.kepalaSekolahNama || s.pimpinanPondokNama)) || 'Pimpinan Lembaga';
        var nip = (isPonpes ? (s.pimpinanPondokNip || s.kepalaSekolahNip) : (s.kepalaSekolahNip || s.pimpinanPondokNip)) || '';
        var rawJab = String(s.raportJabatanPimpinan || '').trim();
        var jabatan = isPonpes
            ? (rawJab || 'Pimpinan Pondok')
            : ((rawJab && rawJab.toLowerCase() !== 'pimpinan pondok') ? rawJab : 'Kepala Madrasah / Sekolah');
        return { nama: nama, nip: nip, jabatan: jabatan };
    }

    function resolveLogoPair(sekolah, instansiMeta) {
        var s = sekolah || {};
        var meta = instansiMeta || {};
        var defaults = (window.BU_RAPORT_PDF && window.BU_RAPORT_PDF.ASSET_DEFAULTS) || {
            logoKiri: './assets/raport/logo-kemenag.png',
            logoKanan: './assets/raport/logo-bu.png'
        };
        var kiri = (s.raportLogoKiriUrl && String(s.raportLogoKiriUrl).trim()) || defaults.logoKiri;
        var metaLogo = String(meta.logoUrl || meta.logo_url || '').trim();
        var kanan = (s.raportLogoKananUrl && String(s.raportLogoKananUrl).trim())
            || (s.sertifikatLogoUrl && String(s.sertifikatLogoUrl).trim())
            || metaLogo
            || defaults.logoKanan;
        return { kiri: kiri, kanan: kanan, defaultKiri: defaults.logoKiri, defaultKanan: defaults.logoKanan };
    }

    function parseLineList(rawText, fallbackArr) {
        var lines = String(rawText || '')
            .split(/\r?\n/)
            .map(function (l) { return l.replace(/^\s*\d+[\.\)]\s*/, '').trim(); })
            .filter(Boolean);
        return lines.length ? lines : fallbackArr.slice();
    }

    /**
     * Build 1:1 A4 Portrait HTML pages for Jadwal Ujian (matching reference template).
     * Smart weight-based pagination guarantees signature & ketentuan never clip at bottom,
     * and dynamic column sizing keeps table width strictly 100% even with 6+ classes.
     */
    function buildJadwalPages(opts) {
        var o = opts || {};
        var rows = Array.isArray(o.rows) ? o.rows.slice() : [];
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var filters = o.filters || {};
        var cfg = o.config || {};

        var selectedClasses = Array.isArray(o.selectedClasses) && o.selectedClasses.length
            ? o.selectedClasses.slice()
            : (Array.isArray(o.kelasList) && o.kelasList.length ? o.kelasList.slice() : ['Semua Kelas']);
        var mergedSingleCol = Boolean(o.mergedSingleCol) || selectedClasses.length <= 1;

        var yayasan = cfg.yayasan || sekolah.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM';
        var lembaga = cfg.lembaga || resolveLembagaName(sekolah, instansiMeta, o.instansi);
        var alamat = cfg.alamat || sekolah.alamatMadrasah || '';
        var telpWeb = cfg.jadwalTelpWeb !== undefined ? cfg.jadwalTelpWeb : (sekolah.jadwalTelpWeb || '');
        var showLogoKop = cfg.showLogoKop !== undefined ? Boolean(cfg.showLogoKop) : Boolean(sekolah.jadwalShowLogo);
        var logos = resolveLogoPair(sekolah, instansiMeta);

        var headerBg = sanitizeHexColor(cfg.jadwalHeaderColor || sekolah.jadwalHeaderColor, '#70C8F5');
        var subjudul = String(cfg.jadwalSubjudul !== undefined ? cfg.jadwalSubjudul : (sekolah.jadwalSubjudul || '')).trim();
        var katTitle = getKategoriFullTitle(filters.kategoriUjian);
        var semLabel = getSemesterLabel(filters.semester);
        var tp = filters.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027';

        var tempat = sekolah.tempatTtdRaport || sekolah.raportSubLokasi || 'Kota';
        var tglCetakRaw = cfg.jadwalTanggalCetak || sekolah.jadwalTanggalCetak || sekolah.tanggalRaport || getLocalTodayIso();
        var tglCetakStr = parseIsoDate(tglCetakRaw) ? formatTanggalOnly(tglCetakRaw) : tglCetakRaw;
        var pimpinan = getPimpinanInfo(sekolah, o.instansi);
        var showTtdImg = cfg.showTtdImg !== undefined ? Boolean(cfg.showTtdImg) : (sekolah.jadwalShowTtd !== false);
        var showPengawas = cfg.showPengawas !== undefined ? Boolean(cfg.showPengawas) : (sekolah.jadwalShowPengawas !== false);
        var ttdImg = showTtdImg ? (sekolah.sertifikatTtdKananImg || '') : '';
        var stampImg = showTtdImg ? (sekolah.sertifikatStempelImg || '') : '';
        var ketentuanLines = parseLineList(
            cfg.jadwalKetentuan !== undefined ? cfg.jadwalKetentuan : sekolah.jadwalKetentuan,
            DEFAULT_KETENTUAN_JADWAL
        );

        function getPengawasForClass(item, kls) {
            var map = (item && item.pengawasByKelas && typeof item.pengawasByKelas === 'object') ? item.pengawasByKelas : {};
            var raw = map[kls];
            if (raw === undefined && kls) {
                var target = String(kls).trim().toLowerCase();
                var keys = Object.keys(map);
                for (var i = 0; i < keys.length; i++) {
                    if (String(keys[i]).trim().toLowerCase() === target) {
                        raw = map[keys[i]];
                        break;
                    }
                }
            }
            var arr = Array.isArray(raw) ? raw : (typeof raw === 'string' && raw.trim() ? raw.split(/[;,|]/) : []);
            var out = [];
            arr.forEach(function (n) {
                var s = String(n || '').trim();
                if (s && out.length < 2 && out.indexOf(s) === -1) out.push(s);
            });
            return out;
        }

        function formatMapelCellHtml(mapelText, pengawasList) {
            var mText = String(mapelText || '').trim() || '-';
            if (!showPengawas || !pengawasList || !pengawasList.length || mText === '-') {
                return esc(mText);
            }
            return '<div class="jdh-cell-mapel-name">' + esc(mText) + '</div>' +
                '<div class="jdh-cell-pengawas">Pgw: ' + esc(pengawasList.join(', ')) + '</div>';
        }

        // Sort rows chronologically
        rows.sort(function (a, b) {
            if (a.tanggal !== b.tanggal) return String(a.tanggal || '') < String(b.tanggal || '') ? -1 : 1;
            var ja = parseInt(a.jamKe, 10) || 0;
            var jb = parseInt(b.jamKe, 10) || 0;
            if (ja !== jb) return ja - jb;
            return (Number(a.urutan) || 0) - (Number(b.urutan) || 0);
        });

        // Estimate visual row weight (accounting for wrapped subject names & optional pengawas lines)
        var isCompact = !mergedSingleCol && selectedClasses.length >= 5;
        var charsPerLine = mergedSingleCol ? 42 : Math.max(11, Math.floor(46 / selectedClasses.length));
        function estimateRowWeight(item) {
            var mapelByKelas = item.mapelByKelas || {};
            var maxLines = 1;
            var hasPgw = false;
            if (mergedSingleCol) {
                var vals = Object.keys(mapelByKelas).map(function (k) { return mapelByKelas[k]; }).filter(Boolean);
                var len = String(vals[0] || '').length;
                maxLines = Math.max(1, Math.ceil(len / charsPerLine));
                if (showPengawas) {
                    var pgwFirst = getPengawasForClass(item, selectedClasses[0]);
                    if (pgwFirst.length) hasPgw = true;
                }
            } else {
                selectedClasses.forEach(function (kls) {
                    var len = String(mapelByKelas[kls] || '').length;
                    var lines = Math.max(1, Math.ceil(len / charsPerLine));
                    if (lines > maxLines) maxLines = lines;
                    if (showPengawas && mapelByKelas[kls] && getPengawasForClass(item, kls).length) {
                        hasPgw = true;
                    }
                });
            }
            return 1 + (maxLines - 1) * 0.55 + (hasPgw ? 0.55 : 0);
        }

        // Flatten into date-grouped slices, allowing very large single-date groups to split cleanly
        var dayGroups = [];
        var dayMap = {};
        rows.forEach(function (r) {
            var key = String(r.tanggal || 'Tanpa Tanggal').trim();
            if (!dayMap[key]) {
                dayMap[key] = { tanggal: key, items: [] };
                dayGroups.push(dayMap[key]);
            }
            dayMap[key].items.push(r);
        });
        dayGroups.forEach(function (grp, idx) { grp.dayNo = idx + 1; });

        var MAX_WEIGHT_NORMAL = 20;
        var footerExtraWeight = Math.min(8, 3 + Math.ceil(ketentuanLines.length * 0.65));
        var MAX_WEIGHT_LAST = Math.max(9, MAX_WEIGHT_NORMAL - footerExtraWeight);

        var pageChunks = [];
        var curChunk = [];
        var curWeight = 0;

        dayGroups.forEach(function (grp) {
            var grpWeight = grp.items.reduce(function (acc, it) { return acc + estimateRowWeight(it); }, 0);
            if (grpWeight <= MAX_WEIGHT_NORMAL) {
                if (curChunk.length > 0 && curWeight + grpWeight > MAX_WEIGHT_NORMAL) {
                    pageChunks.push({ groups: curChunk, weight: curWeight });
                    curChunk = [];
                    curWeight = 0;
                }
                curChunk.push(grp);
                curWeight += grpWeight;
            } else {
                // Split oversized single-date group cleanly across pages
                var subItems = [];
                var subW = 0;
                grp.items.forEach(function (it) {
                    var w = estimateRowWeight(it);
                    if ((curWeight + subW + w > MAX_WEIGHT_NORMAL) && (curChunk.length > 0 || subItems.length > 0)) {
                        if (subItems.length > 0) {
                            curChunk.push({ tanggal: grp.tanggal, dayNo: grp.dayNo, items: subItems });
                            curWeight += subW;
                            subItems = [];
                            subW = 0;
                        }
                        pageChunks.push({ groups: curChunk, weight: curWeight });
                        curChunk = [];
                        curWeight = 0;
                    }
                    subItems.push(it);
                    subW += w;
                });
                if (subItems.length > 0) {
                    curChunk.push({ tanggal: grp.tanggal, dayNo: grp.dayNo, items: subItems });
                    curWeight += subW;
                }
            }
        });
        if (curChunk.length > 0 || pageChunks.length === 0) {
            pageChunks.push({ groups: curChunk, weight: curWeight });
        }

        // Ensure the last page has comfortable vertical room for signature + ketentuan (never clip!)
        var lastPageObj = pageChunks[pageChunks.length - 1];
        if (lastPageObj && lastPageObj.groups.length > 1 && lastPageObj.weight > MAX_WEIGHT_LAST) {
            var movedGroups = [];
            var movedWeight = 0;
            while (lastPageObj.groups.length > 1 && lastPageObj.weight > MAX_WEIGHT_LAST) {
                var popped = lastPageObj.groups.pop();
                var pw = popped.items.reduce(function (acc, it) { return acc + estimateRowWeight(it); }, 0);
                lastPageObj.weight -= pw;
                movedGroups.unshift(popped);
                movedWeight += pw;
            }
            if (movedGroups.length > 0) {
                pageChunks.push({ groups: movedGroups, weight: movedWeight });
            }
        }

        // Strictly keep total table width === 100% for ANY number of classes
        var wNo = isCompact ? 5 : 6;
        var wDay = isCompact ? 18 : 22;
        var wJam = isCompact ? 6 : 7;
        var wWkt = isCompact ? 13 : 15;
        var wMapelTotal = 100 - (wNo + wDay + wJam + wWkt);
        var perClassWidth = mergedSingleCol
            ? wMapelTotal
            : (Math.floor((wMapelTotal / selectedClasses.length) * 100) / 100);
        var thBgStyle = 'background-color:' + headerBg + ';';

        var theadHtml = mergedSingleCol
            ? '<tr>' +
                '<th style="width:' + wNo + '%;' + thBgStyle + '">NO.</th>' +
                '<th style="width:' + wDay + '%;' + thBgStyle + '">HARI / TANGGAL</th>' +
                '<th style="width:' + wJam + '%;' + thBgStyle + '">JAM KE-</th>' +
                '<th style="width:' + wWkt + '%;' + thBgStyle + '">WAKTU</th>' +
                '<th style="width:' + wMapelTotal + '%;' + thBgStyle + '">MATA PELAJARAN</th>' +
              '</tr>'
            : '<tr>' +
                '<th rowspan="2" style="width:' + wNo + '%;' + thBgStyle + '">NO.</th>' +
                '<th rowspan="2" style="width:' + wDay + '%;' + thBgStyle + '">HARI / TANGGAL</th>' +
                '<th rowspan="2" style="width:' + wJam + '%;' + thBgStyle + '">JAM KE-</th>' +
                '<th rowspan="2" style="width:' + wWkt + '%;' + thBgStyle + '">WAKTU</th>' +
                '<th colspan="' + selectedClasses.length + '" style="' + thBgStyle + '">MATA PELAJARAN</th>' +
              '</tr><tr>' +
                selectedClasses.map(function (kls) {
                    return '<th style="width:' + perClassWidth + '%;' + thBgStyle + '">' + esc(kls) + '</th>';
                }).join('') +
              '</tr>';

        return pageChunks.map(function (chunkObj, pageIdx) {
            var chunk = chunkObj.groups;
            var isLastPage = pageIdx === pageChunks.length - 1;
            var tbodyHtml = '';

            if (!chunk.length) {
                var totalCols = mergedSingleCol ? 5 : (4 + selectedClasses.length);
                tbodyHtml = '<tr><td colspan="' + totalCols + '" style="padding:18px;color:#555;">Belum ada baris jadwal ujian yang ditambahkan.</td></tr>';
            } else {
                chunk.forEach(function (grp) {
                    var rowSpan = grp.items.length;
                    var dayText = formatHariTanggalIndonesia(grp.tanggal);
                    grp.items.forEach(function (item, iIdx) {
                        var mapelByKelas = item.mapelByKelas || {};
                        var trClass = iIdx === 0 ? ' class="jdh-day-start"' : '';
                        var dayCells = iIdx === 0
                            ? '<td rowspan="' + rowSpan + '" class="jdh-cell-no">' + grp.dayNo + '</td>' +
                              '<td rowspan="' + rowSpan + '" class="jdh-cell-day">' + esc(dayText) + '</td>'
                            : '';

                        var mapelCells = '';
                        if (mergedSingleCol) {
                            var firstCls = selectedClasses[0];
                            var mVal = mapelByKelas[firstCls];
                            if (!mVal) {
                                var vals = Object.keys(mapelByKelas).map(function (k) { return mapelByKelas[k]; }).filter(Boolean);
                                mVal = vals[0] || '-';
                            }
                            var mergedPgw = getPengawasForClass(item, firstCls);
                            if (!mergedPgw.length && item.pengawasByKelas) {
                                Object.keys(item.pengawasByKelas).forEach(function (k) {
                                    getPengawasForClass(item, k).forEach(function (n) {
                                        if (mergedPgw.length < 2 && mergedPgw.indexOf(n) === -1) mergedPgw.push(n);
                                    });
                                });
                            }
                            mapelCells = '<td>' + formatMapelCellHtml(mVal, mergedPgw) + '</td>';
                        } else {
                            mapelCells = selectedClasses.map(function (kls) {
                                return '<td>' + formatMapelCellHtml(mapelByKelas[kls] || '-', getPengawasForClass(item, kls)) + '</td>';
                            }).join('');
                        }

                        tbodyHtml += '<tr' + trClass + '>' +
                            dayCells +
                            '<td class="jdh-cell-jam">' + esc(item.jamKe || (iIdx + 1)) + '</td>' +
                            '<td class="jdh-cell-waktu">' + esc(item.waktu || '-') + '</td>' +
                            mapelCells +
                        '</tr>';
                    });
                });
            }

            var kopLogoLeft = showLogoKop ? buildSafeImgTag(logos.kiri, 'jdh-jadwal-kop-logo', logos.defaultKiri) : '';
            var kopLogoRight = showLogoKop ? buildSafeImgTag(logos.kanan, 'jdh-jadwal-kop-logo', logos.defaultKanan) : '';

            var stampMmVal = Math.max(22, Math.min(56, parseInt(sekolah.sertifikatStempelSizeMm || '40', 10) || 40));
            var ttdMmVal = Math.max(12, Math.min(38, parseInt(sekolah.sertifikatTtdKananSizeMm || '20', 10) || 20));
            var stampLeftMm = Math.round((-stampMmVal * 0.45) * 10) / 10;
            var stampTopMm = Math.round(((18 - stampMmVal) / 2) * 10) / 10;
            var stampStyle = 'width:' + stampMmVal + 'mm;height:' + stampMmVal + 'mm;left:' + stampLeftMm + 'mm;top:' + stampTopMm + 'mm;';
            var ttdStyle = 'height:' + ttdMmVal + 'mm;max-height:' + ttdMmVal + 'mm;max-width:' + Math.round(ttdMmVal * 2.5) + 'mm;';

            var footerHtml = isLastPage
                ? '<div class="jdh-jadwal-sign-wrap">' +
                    '<div class="jdh-jadwal-sign-box">' +
                        '<div>' + esc(tempat) + ', ' + esc(tglCetakStr) + '</div>' +
                        '<div>' + esc(pimpinan.jabatan) + '</div>' +
                        '<div class="jdh-jadwal-sign-space">' +
                            (stampImg ? buildSafeImgTag(stampImg, 'jdh-jadwal-stamp-img', '', stampStyle) : '') +
                            (ttdImg ? buildSafeImgTag(ttdImg, 'jdh-jadwal-sign-img', '', ttdStyle) : '') +
                        '</div>' +
                        '<div class="jdh-jadwal-sign-name">' + esc(pimpinan.nama) + '</div>' +
                        (pimpinan.nip && pimpinan.nip !== '-' ? '<div class="jdh-jadwal-sign-nip">NIP. ' + esc(pimpinan.nip) + '</div>' : '') +
                    '</div>' +
                  '</div>' +
                  '<div class="jdh-jadwal-ketentuan">' +
                    '<div class="jdh-jadwal-ketentuan-title">Ketentuan pelaksanaan:</div>' +
                    '<ol>' + ketentuanLines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
                  '</div>'
                : '<div style="margin-top:auto;text-align:right;font-size:8pt;color:#444;">Halaman ' + (pageIdx + 1) + ' dari ' + pageChunks.length + '</div>';

            return '<div class="jdh-page jdh-jadwal-page">' +
                '<div class="jdh-jadwal-kop">' +
                    kopLogoLeft +
                    '<div class="jdh-jadwal-kop-text">' +
                        '<div class="jdh-jadwal-kop-yayasan">' + esc(yayasan) + '</div>' +
                        '<div class="jdh-jadwal-kop-lembaga">' + esc(lembaga) + '</div>' +
                        (alamat ? '<div class="jdh-jadwal-kop-alamat">' + esc(alamat) + '</div>' : '') +
                        (telpWeb ? '<div class="jdh-jadwal-kop-kontak">' + esc(telpWeb) + '</div>' : '') +
                    '</div>' +
                    kopLogoRight +
                '</div>' +
                '<div class="jdh-jadwal-title-block">' +
                    '<div class="jdh-jadwal-title-main">JADWAL ' + esc(katTitle) + ' ' + esc(semLabel) +
                        (subjudul ? ' <span class="jdh-jadwal-title-sub">' + esc(subjudul) + '</span>' : '') +
                    '</div>' +
                    '<div class="jdh-jadwal-title-main">TAHUN PELAJARAN ' + esc(tp) + '</div>' +
                '</div>' +
                '<div class="jdh-jadwal-table-frame">' +
                    '<table class="jdh-jadwal-table' + (isCompact ? ' is-compact' : '') + '">' +
                        '<thead>' + theadHtml + '</thead>' +
                        '<tbody>' + tbodyHtml + '</tbody>' +
                    '</table>' +
                '</div>' +
                footerHtml +
            '</div>';
        });
    }

    /**
     * Build 1:1 A4 Portrait HTML pages for Daftar Hadir Peserta + Kolom Nilai
     * (matching reference template + user-requested Nilai column).
     */
    function buildDaftarHadirPages(opts) {
        var o = opts || {};
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var filters = o.filters || {};
        var students = Array.isArray(o.students) ? o.students : [];
        var gradesByMapel = o.gradesByMapel || {};
        var includeNilai = Boolean(o.includeNilai);
        var sessions = Array.isArray(o.sessions) && o.sessions.length ? o.sessions : [{}];

        var logos = resolveLogoPair(sekolah, instansiMeta);
        var katTitle = getKategoriFullTitle(filters.kategoriUjian);
        var semLabel = getSemesterLabel(filters.semester);
        var semNum = getSemesterNumber(filters.semester);
        var semDisplay = semLabel + ' (' + semNum + ')';
        var tp = filters.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027';

        var kotaKab = o.kotaKab || sekolah.hadirKotaKab || sekolah.raportKabupaten || sekolah.tempatTtdRaport || '-';
        var namaLembaga = o.namaLembaga || resolveLembagaName(sekolah, instansiMeta, o.instansi);
        var kodeSekolah = o.kodeSekolah || sekolah.hadirKodeSekolah || sekolah.nsm || '-';
        var footerBarText = sekolah.raportYayasan || namaLembaga || 'LEMBAGA PENDIDIKAN';

        var labelKiri = o.labelKiri || sekolah.hadirLabelKiri || 'Pengawas I';
        var labelKanan = o.labelKanan || sekolah.hadirLabelKanan || 'Pengawas II';
        var namaKiri = String(o.namaKiri || '').trim();
        var nipKiri = String(o.nipKiri || '').trim();
        var namaKanan = String(o.namaKanan || '').trim();
        var nipKanan = String(o.nipKanan || '').trim();
        var keteranganLines = parseLineList(
            o.keterangan !== undefined ? o.keterangan : sekolah.hadirKeterangan,
            DEFAULT_KETERANGAN_HADIR
        );

        var ROWS_PER_PAGE = 25;
        var allPages = [];

        sessions.forEach(function (sess) {
            var mapelName = String(sess.mapel || '-').trim();
            var kelasName = String(sess.kelas || filters.kelas || '-').trim();
            var ruangName = String(sess.ruang || o.ruang || '').trim();
            var ruangDisplay = ruangName ? (kelasName + ' / ' + ruangName) : kelasName;
            var hariStr = sess.tanggal ? formatHariOnly(sess.tanggal) : (sess.hari || '-');
            var tglStr = sess.tanggal ? formatTanggalOnly(sess.tanggal) : '-';
            var sesiStr = String(sess.jamKe || sess.sesi || '1').trim();
            var pukulStr = String(sess.waktu || sess.pukul || '-').trim();

            var mapelGradeMap = includeNilai ? (gradesByMapel[mapelName.toLowerCase()] || {}) : {};

            var sessPgw = Array.isArray(sess.pengawas)
                ? sess.pengawas.map(function (n) { return String(n || '').trim(); }).filter(Boolean).slice(0, 2)
                : (typeof sess.pengawas === 'string' && sess.pengawas.trim()
                    ? sess.pengawas.split(/[;,|]/).map(function (n) { return n.trim(); }).filter(Boolean).slice(0, 2)
                    : []);

            var effNamaKiri = namaKiri;
            var effNipKiri = nipKiri;
            var effNamaKanan = namaKanan;
            var effNipKanan = nipKanan;
            var singleSignerMode = false;

            if (sessPgw.length >= 2) {
                effNamaKiri = sessPgw[0];
                effNamaKanan = sessPgw[1];
                effNipKiri = (sessPgw[0] === namaKiri) ? nipKiri : '';
                effNipKanan = (sessPgw[1] === namaKanan) ? nipKanan : '';
            } else if (sessPgw.length === 1) {
                if (!namaKanan) {
                    singleSignerMode = true;
                    effNamaKiri = sessPgw[0];
                    effNipKiri = (sessPgw[0] === namaKiri) ? nipKiri : '';
                } else {
                    effNamaKiri = sessPgw[0];
                    effNipKiri = (sessPgw[0] === namaKiri) ? nipKiri : '';
                }
            } else if (namaKiri && !namaKanan && Boolean(sess.preferSingleIfOne)) {
                singleSignerMode = true;
            }

            var signersHtml = singleSignerMode
                ? '<div class="jdh-hadir-signers is-single">' +
                    '<div class="jdh-hadir-signer-col">' +
                        '<div class="jdh-hadir-signer-role">' + esc(labelKiri === 'Pengawas I' ? 'Pengawas Ruang' : labelKiri) + '</div>' +
                        '<div class="jdh-hadir-signer-name">( ' + esc(effNamaKiri || '................................') + ' )</div>' +
                        '<div class="jdh-hadir-signer-nip">NIP. ' + esc(effNipKiri) + '</div>' +
                    '</div>' +
                  '</div>'
                : '<div class="jdh-hadir-signers">' +
                    '<div class="jdh-hadir-signer-col">' +
                        '<div class="jdh-hadir-signer-role">' + esc(labelKiri) + '</div>' +
                        '<div class="jdh-hadir-signer-name">( ' + esc(effNamaKiri || '................................') + ' )</div>' +
                        '<div class="jdh-hadir-signer-nip">NIP. ' + esc(effNipKiri) + '</div>' +
                    '</div>' +
                    '<div class="jdh-hadir-signer-col">' +
                        '<div class="jdh-hadir-signer-role">' + esc(labelKanan) + '</div>' +
                        '<div class="jdh-hadir-signer-name">( ' + esc(effNamaKanan || '................................') + ' )</div>' +
                        '<div class="jdh-hadir-signer-nip">NIP. ' + esc(effNipKanan) + '</div>' +
                    '</div>' +
                  '</div>';

            var totalStudents = students.length;
            var pageCount = Math.max(1, Math.ceil(totalStudents / ROWS_PER_PAGE));

            for (var pIdx = 0; pIdx < pageCount; pIdx++) {
                var startIdx = pIdx * ROWS_PER_PAGE;
                var slice = students.slice(startIdx, startIdx + ROWS_PER_PAGE);
                var isLastSessionPage = pIdx === pageCount - 1;

                var rowsHtml = '';
                if (!slice.length) {
                    rowsHtml = '<tr><td colspan="6" style="text-align:center;padding:18px;color:#555;">Belum ada siswa aktif terdaftar pada kelas ' + esc(kelasName) + '.</td></tr>';
                } else {
                    slice.forEach(function (stu, idx) {
                        var nomor = startIdx + idx + 1;
                        var idCode = stu.nisn || stu.nis || stu.id || '-';
                        var isOdd = (nomor % 2) === 1;
                        var ttdClass = isOdd ? 'jdh-hadir-col-ttd jdh-ttd-odd' : 'jdh-hadir-col-ttd jdh-ttd-even';
                        var nilaiVal = '';
                        if (includeNilai) {
                            var foundScore = mapelGradeMap[String(stu.nama || '').trim().toLowerCase()];
                            if (foundScore !== undefined && foundScore !== null && foundScore !== '') {
                                nilaiVal = String(foundScore);
                            }
                        }

                        rowsHtml += '<tr>' +
                            '<td class="jdh-hadir-col-no">' + nomor + '</td>' +
                            '<td class="jdh-hadir-col-nis">' + esc(idCode) + '</td>' +
                            '<td class="jdh-hadir-col-nama">' + esc(stu.nama) + '</td>' +
                            '<td class="' + ttdClass + '">' + nomor + '.</td>' +
                            '<td class="jdh-hadir-col-nilai">' + esc(nilaiVal) + '</td>' +
                            '<td class="jdh-hadir-col-ket"></td>' +
                        '</tr>';
                    });
                }

                var bottomBlockHtml = isLastSessionPage
                    ? '<div class="jdh-hadir-bottom">' +
                        '<div class="jdh-hadir-notes">' +
                            '<div class="jdh-hadir-notes-title">Keterangan :</div>' +
                            '<ol>' + keteranganLines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
                        '</div>' +
                        '<div class="jdh-hadir-footer-grid">' +
                            '<div class="jdh-hadir-rekap-box">' +
                                '<div class="jdh-hadir-rekap-row"><span>Jumlah Peserta yang Seharusnya Hadir</span><span>: <span class="jdh-hadir-rekap-val">' + totalStudents + '</span> orang</span></div>' +
                                '<div class="jdh-hadir-rekap-row"><span>Jumlah Peserta yang Tidak Hadir</span><span>: <span class="jdh-hadir-rekap-val">&nbsp;</span> orang</span></div>' +
                                '<div class="jdh-hadir-rekap-row is-bold"><span>Jumlah Peserta Hadir</span><span>: <span class="jdh-hadir-rekap-val">&nbsp;</span> orang</span></div>' +
                            '</div>' +
                            signersHtml +
                        '</div>' +
                      '</div>'
                    : '<div class="jdh-hadir-page-num">Bersambung ke halaman berikutnya (Halaman ' + (pIdx + 1) + ' dari ' + pageCount + ')</div>';

                var pageHtml = '<div class="jdh-page jdh-hadir-page">' +
                    '<div class="jdh-hadir-kop">' +
                        '<div class="jdh-hadir-logo-box">' + buildSafeImgTag(logos.kiri, '', logos.defaultKiri) + '</div>' +
                        '<div class="jdh-hadir-kop-center">' +
                            '<div class="jdh-hadir-kop-title">DAFTAR HADIR PESERTA</div>' +
                            '<div class="jdh-hadir-kop-title">' + esc(katTitle) + ' ' + esc(semLabel) + '</div>' +
                            '<div class="jdh-hadir-kop-title">TAHUN PELAJARAN ' + esc(tp) + '</div>' +
                        '</div>' +
                        '<div class="jdh-hadir-logo-box">' + buildSafeImgTag(logos.kanan, '', logos.defaultKanan) + '</div>' +
                    '</div>' +
                    '<div class="jdh-hadir-meta-grid">' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">KOTA/KABUPATEN</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(kotaKab) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">SEMESTER</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(semDisplay) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">SEKOLAH/MADRASAH</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(namaLembaga) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">NSM / KODE</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(kodeSekolah) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">KELAS / RUANG</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(ruangDisplay) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">SESI / JAM</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(sesiStr) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">HARI</span><span class="jdh-hadir-meta-colon">:</span><div class="jdh-hadir-meta-split"><span class="jdh-hadir-meta-val">' + esc(hariStr) + '</span><span>TANGGAL :</span><span class="jdh-hadir-meta-val">' + esc(tglStr) + '</span></div></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">PUKUL</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(pukulStr) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">MATA PELAJARAN</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(mapelName) + '</span></div>' +
                        '<div></div>' +
                    '</div>' +
                    '<table class="jdh-hadir-table">' +
                        '<thead><tr>' +
                            '<th class="jdh-hadir-col-no">No.</th>' +
                            '<th class="jdh-hadir-col-nis">NIS / NISN</th>' +
                            '<th class="jdh-hadir-col-nama">Nama Peserta</th>' +
                            '<th class="jdh-hadir-col-ttd">Tanda Tangan</th>' +
                            '<th class="jdh-hadir-col-nilai">Nilai</th>' +
                            '<th class="jdh-hadir-col-ket">Ket</th>' +
                        '</tr></thead>' +
                        '<tbody>' + rowsHtml + '</tbody>' +
                    '</table>' +
                    bottomBlockHtml +
                    '<div class="jdh-hadir-bottom-bar">' +
                        '<div class="jdh-hadir-bar-sq"></div>' +
                        '<div class="jdh-hadir-bar-center">' + esc(footerBarText) + '</div>' +
                        '<div class="jdh-hadir-bar-sq"></div>' +
                    '</div>' +
                '</div>';

                allPages.push(pageHtml);
            }
        });

        return allPages;
    }

    function openJadwalPreview(opts) {
        if (!window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.openCustomPreview !== 'function') {
            if (typeof Swal !== 'undefined') Swal.fire('Error', 'Modul pratinjau PDF belum siap. Muat ulang halaman.', 'error');
            return;
        }
        var pages = buildJadwalPages(opts);
        var f = (opts && opts.filters) || {};
        var katSlug = String(f.kategoriUjian || 'PAS').replace(/[^a-zA-Z0-9]+/g, '_');
        var semSlug = getSemesterLabel(f.semester);
        var tpSlug = String(f.tahunPelajaran || '2026').replace(/[^a-zA-Z0-9]+/g, '_');
        var instSlug = String((opts && opts.instansi) || 'INSTANSI').replace(/[^a-zA-Z0-9]+/g, '_');

        window.BU_RAPORT_PDF.openCustomPreview(
            {
                title: 'Jadwal Ujian ' + katSlug + ' ' + semSlug,
                fileName: 'Jadwal_Ujian_' + instSlug + '_' + katSlug + '_' + semSlug + '_' + tpSlug + '.pdf',
                orientation: 'portrait',
                pagesHtml: pages
            },
            'Jadwal Ujian A4 Portrait | ' + katSlug + ' ' + semSlug + ' TP ' + (f.tahunPelajaran || '') + ' (' + pages.length + ' halaman)',
            'Pratinjau Jadwal Ujian (A4 Portrait)'
        );
    }

    function openDaftarHadirPreview(opts) {
        if (!window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.openCustomPreview !== 'function') {
            if (typeof Swal !== 'undefined') Swal.fire('Error', 'Modul pratinjau PDF belum siap. Muat ulang halaman.', 'error');
            return;
        }
        var pages = buildDaftarHadirPages(opts);
        var f = (opts && opts.filters) || {};
        var kelasSlug = String(f.kelas || 'Kelas').replace(/[^a-zA-Z0-9]+/g, '_');
        var katSlug = String(f.kategoriUjian || 'PAS').replace(/[^a-zA-Z0-9]+/g, '_');
        var sessions = Array.isArray(opts.sessions) ? opts.sessions : [];
        var mapelSlug = sessions.length === 1
            ? String(sessions[0].mapel || 'Mapel').replace(/[^a-zA-Z0-9]+/g, '_')
            : 'Paket_Jadwal';

        window.BU_RAPORT_PDF.openCustomPreview(
            {
                title: 'Daftar Hadir ' + (f.kelas || '') + ' - ' + mapelSlug,
                fileName: 'Daftar_Hadir_' + kelasSlug + '_' + mapelSlug + '_' + katSlug + '.pdf',
                orientation: 'portrait',
                pagesHtml: pages
            },
            'Daftar Hadir A4 Portrait | Kelas ' + (f.kelas || '') + ' · ' + sessions.length + ' sesi (' + pages.length + ' halaman)',
            'Pratinjau Daftar Hadir Peserta (A4 Portrait)'
        );
    }

    window.BU_JADWAL_HADIR_PDF = {
        DEFAULT_KETENTUAN_JADWAL: DEFAULT_KETENTUAN_JADWAL,
        DEFAULT_KETERANGAN_HADIR: DEFAULT_KETERANGAN_HADIR,
        getLocalTodayIso: getLocalTodayIso,
        toIsoDateString: toIsoDateString,
        formatHariTanggalIndonesia: formatHariTanggalIndonesia,
        formatHariOnly: formatHariOnly,
        formatTanggalOnly: formatTanggalOnly,
        buildJadwalPages: buildJadwalPages,
        buildDaftarHadirPages: buildDaftarHadirPages,
        openJadwalPreview: openJadwalPreview,
        openDaftarHadirPreview: openDaftarHadirPreview
    };
})();
