(function () {
    'use strict';

    var BULAN_ID = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    // Standard ISO/IEC 15417 Code 128 patterns (bar/space widths, 11 modules each; stop = 13 modules)
    var CODE128_PATTERNS = [
        '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
        '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
        '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
        '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
        '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
        '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
        '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
        '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
        '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
        '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
        '114131','311141','411131','211412','211214','211232','2331112'
    ];

    var BARCODE_CACHE = {};
    var WAVE_CACHE = {};
    var DOOR_ICON_CACHE = '';
    var PANITIA_BG_CACHE = {};
    var PANITIA_ICON_CACHE = {};
    var AVATAR_SILHOUETTE_CACHE = '';

    function esc(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function padNum(n, width) {
        var s = String(Math.max(0, parseInt(n, 10) || 0));
        while (s.length < width) s = '0' + s;
        return s;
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
        if (/GMT|UTC|^\w{3}\s+\w{3}\s+\d{1,2}\s+\d{4}/i.test(s)) {
            var dt3 = new Date(s);
            if (!isNaN(dt3.getTime())) return dt3;
        }
        return null;
    }

    function formatTanggalIndonesia(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return String(dateStr || '').trim();
        return dt.getDate() + ' ' + BULAN_ID[dt.getMonth()] + ' ' + dt.getFullYear();
    }

    function formatTtl(tempat, tanggal) {
        var t = String(tempat || '').trim();
        var d = formatTanggalIndonesia(tanggal);
        if (t && d) return t + ', ' + d;
        return t || d || '-';
    }

    function buildSafeImgTag(src, className, fallbackSrc) {
        var s = String(src || '').trim();
        if (!s) return '';
        var isData = s.indexOf('data:') === 0;
        var isRelative = s.indexOf('./') === 0 || s.indexOf('/') === 0;
        var corsAttr = (!isData && !isRelative) ? ' crossorigin="anonymous"' : '';
        var onErr = fallbackSrc
            ? ' onerror="if(!this.dataset.fb){this.dataset.fb=\'1\';this.src=\'' + esc(fallbackSrc) + '\';}else{this.style.display=\'none\';}"'
            : ' onerror="this.style.display=\'none\'"';
        return '<img class="' + esc(className || '') + '" src="' + esc(s) + '" alt=""' + corsAttr + onErr + '>';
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

    function resolvePimpinanInfo(sekolah, instansi) {
        var s = sekolah || {};
        var isPonpes = String(instansi || 'PONPES').trim().toUpperCase() === 'PONPES';
        var nama = (isPonpes ? (s.pimpinanPondokNama || s.kepalaSekolahNama) : (s.kepalaSekolahNama || s.pimpinanPondokNama)) || 'Kepala Madrasah';
        var rawJab = String(s.raportJabatanPimpinan || '').trim();
        var jabatan = isPonpes
            ? (rawJab || 'Pimpinan Pondok')
            : ((rawJab && rawJab.toLowerCase() !== 'pimpinan pondok') ? rawJab : 'Kepala Madrasah');
        return { nama: nama, jabatan: jabatan };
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

    // Pure-canvas Code 128B PNG barcode generator (scannable, crisp in html2canvas & vector print)
    function generateCode128DataUrl(rawText) {
        var text = String(rawText || '00-0-000').replace(/[^\x20-\x7E]/g, '').trim() || '00-0-000';
        if (BARCODE_CACHE[text]) return BARCODE_CACHE[text];

        var codes = [104]; // Start Code B
        var checksum = 104;
        for (var i = 0; i < text.length; i++) {
            var val = text.charCodeAt(i) - 32;
            if (val < 0 || val > 94) val = 0;
            codes.push(val);
            checksum += val * (i + 1);
        }
        codes.push(checksum % 103);
        codes.push(106); // Stop

        var quiet = 8;
        var totalModules = quiet * 2;
        for (var c = 0; c < codes.length; c++) {
            var pat = CODE128_PATTERNS[codes[c]];
            for (var p = 0; p < pat.length; p++) {
                totalModules += parseInt(pat.charAt(p), 10);
            }
        }

        var barUnit = 3;
        var height = 72;
        var canvas = document.createElement('canvas');
        canvas.width = totalModules * barUnit;
        canvas.height = height;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#111827';

        var x = quiet * barUnit;
        for (var ci = 0; ci < codes.length; ci++) {
            var pattern = CODE128_PATTERNS[codes[ci]];
            for (var pi = 0; pi < pattern.length; pi++) {
                var w = parseInt(pattern.charAt(pi), 10) * barUnit;
                if (pi % 2 === 0) {
                    ctx.fillRect(x, 0, w, height);
                }
                x += w;
            }
        }

        var dataUrl = canvas.toDataURL('image/png');
        BARCODE_CACHE[text] = dataUrl;
        return dataUrl;
    }

    // Crisp offscreen-canvas PNG Door icon (100% compatible with html2canvas 1.4.1 & vector print)
    function getDoorIconDataUri() {
        if (DOOR_ICON_CACHE) return DOOR_ICON_CACHE;
        try {
            var canvas = document.createElement('canvas');
            canvas.width = 48;
            canvas.height = 48;
            var ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, 48, 48);
                ctx.fillStyle = '#000000';
                // Floor bar
                ctx.fillRect(4, 40, 40, 4);
                // Outer door frame
                ctx.fillRect(10, 6, 4, 34);
                ctx.fillRect(34, 6, 4, 34);
                ctx.fillRect(10, 6, 28, 4);
                // Open door leaf (angled perspective)
                ctx.beginPath();
                ctx.moveTo(14, 10);
                ctx.lineTo(28, 13);
                ctx.lineTo(28, 39);
                ctx.lineTo(14, 40);
                ctx.closePath();
                ctx.fill();
                // Door knob (white dot)
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.arc(24, 26, 2.2, 0, Math.PI * 2);
                ctx.fill();
                DOOR_ICON_CACHE = canvas.toDataURL('image/png');
                return DOOR_ICON_CACHE;
            }
        } catch (e) {}
        return '';
    }

    // High-DPI offscreen-canvas PNG Curved Wave Header for Kartu Peserta (bulletproof in html2canvas 1.4.1)
    function buildKartuWaveDataUri(theme) {
        var key = theme || 'hijau';
        if (WAVE_CACHE[key]) return WAVE_CACHE[key];
        var palette = {
            hijau: { top: '#84cc16', mid: '#a3e635', stroke: '#15803d', accent: '#facc15' },
            biru:  { top: '#38bdf8', mid: '#93c5fd', stroke: '#1d4ed8', accent: '#bae6fd' },
            teal:  { top: '#2dd4bf', mid: '#99f6e4', stroke: '#0f766e', accent: '#fde047' }
        };
        var p = palette[key] || palette.hijau;
        try {
            var W = 800;
            var H = 108;
            var canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = H;
            var ctx = canvas.getContext('2d');
            if (ctx) {
                // Clean white upper background
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, W, H);

                // Lower gradient curved swoosh fill
                var grad = ctx.createLinearGradient(0, 0, W, 0);
                grad.addColorStop(0, p.accent);
                grad.addColorStop(0.55, p.top);
                grad.addColorStop(1, p.mid);

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(0, 60);
                ctx.quadraticCurveTo(290, 102, 570, 68);
                ctx.quadraticCurveTo(700, 50, W, 24);
                ctx.lineTo(W, H);
                ctx.lineTo(0, H);
                ctx.closePath();
                ctx.fill();

                // Crisp dark accent ribbon along the wave crest
                ctx.fillStyle = p.stroke;
                ctx.beginPath();
                ctx.moveTo(0, 50);
                ctx.quadraticCurveTo(296, 96, 576, 60);
                ctx.quadraticCurveTo(704, 42, W, 16);
                ctx.lineTo(W, 28);
                ctx.quadraticCurveTo(704, 54, 576, 72);
                ctx.quadraticCurveTo(296, 106, 0, 68);
                ctx.closePath();
                ctx.fill();

                WAVE_CACHE[key] = canvas.toDataURL('image/png');
                return WAVE_CACHE[key];
            }
        } catch (e) {}
        return '';
    }

    function getKartuBarBg(theme) {
        if (theme === 'biru') return 'linear-gradient(90deg, #2563eb 0%, #93c5fd 78%, rgba(255,255,255,0) 100%)';
        if (theme === 'teal') return 'linear-gradient(90deg, #0d9488 0%, #5eead4 78%, rgba(255,255,255,0) 100%)';
        return 'linear-gradient(90deg, #16a34a 0%, #86efac 78%, rgba(255,255,255,0) 100%)';
    }

    function sortStudentsAlpha(list) {
        return list.slice().sort(function (a, b) {
            var na = String(a.nama_siswa || a.nama || '').trim().toLowerCase();
            var nb = String(b.nama_siswa || b.nama || '').trim().toLowerCase();
            return na.localeCompare(nb, 'id', { numeric: true, sensitivity: 'base' });
        });
    }

    function normalizeStudent(raw) {
        return {
            id: String(raw.id || ''),
            nama: String(raw.nama_siswa || raw.nama || '').trim(),
            kelas: String(raw.kelas || '').trim(),
            nis: String(raw.nis || '').trim(),
            nisn: String(raw.nisn || '').trim(),
            tempat_lahir: String(raw.tempat_lahir || '').trim(),
            tanggal_lahir: String(raw.tanggal_lahir || '').trim(),
            foto: String(raw.foto || '').trim(),
            status: String(raw.status || 'Aktif').trim()
        };
    }

    /**
     * Build ordered desk layout coordinates for (cols x rows).
     * Returns array of length (cols * rows), where each entry is { deskNo, col, row }.
     * Modes:
     * - 'col'    : Column-major top→bottom (default, matches PDF reference: Meja 1-5 col 1, 6-10 col 2...)
     * - 'row'    : Row-major left→right (Meja 1-4 row 1, 5-8 row 2...)
     * - 'zigzag' : Snake column-major (col 1 down, col 2 up, col 3 down...)
     */
    function buildDeskGridMap(cols, rows, orderMode) {
        var grid = [];
        for (var r = 0; r < rows; r++) {
            for (var c = 0; c < cols; c++) {
                var deskNo;
                if (orderMode === 'row') {
                    deskNo = r * cols + c + 1;
                } else if (orderMode === 'zigzag') {
                    deskNo = (c % 2 === 0)
                        ? (c * rows + r + 1)
                        : (c * rows + (rows - 1 - r) + 1);
                } else {
                    deskNo = c * rows + r + 1;
                }
                grid.push({ row: r, col: c, deskNo: deskNo });
            }
        }
        return grid;
    }

    /**
     * Build Room Plan (rooms + desks + seats + Nomor Peserta) shared by all 3 PDF generators.
     *
     * Options:
     * - students: array of raw student objects (will filter Aktif if onlyActive !== false)
     * - selectedClasses: array of class names (in preferred order)
     * - distributionMode: 'per_kelas' | 'auto_kapasitas' | 'silang_kelas'
     * - cols: number (2..5, default 4)
     * - rows: number (3..6, default 5)
     * - seatsPerDesk: 1 | 2 (default 2)
     * - deskOrder: 'col' | 'row' | 'zigzag' (default 'col')
     * - roomPrefix: string (default 'R-')
     * - noPesPrefix: string (default '01')
     * - noPesMode: 'auto' | 'nis' | 'nisn' (default 'auto')
     * - splitRightOffset: boolean (if 2 seats/desk, right seat starts at 101 like 01-1-001 vs 01-1-101)
     */
    function buildRoomPlan(opts) {
        var o = opts || {};
        var cols = Math.max(2, Math.min(5, parseInt(o.cols, 10) || 4));
        var rows = Math.max(3, Math.min(6, parseInt(o.rows, 10) || 5));
        var seatsPerDesk = (parseInt(o.seatsPerDesk, 10) === 1) ? 1 : 2;
        var deskCount = cols * rows;
        var roomCapacity = deskCount * seatsPerDesk;
        var deskOrder = o.deskOrder || 'col';
        var roomPrefix = (o.roomPrefix !== undefined && String(o.roomPrefix).trim() !== '') ? String(o.roomPrefix).trim() : 'R-';
        var noPesPrefix = (o.noPesPrefix !== undefined && String(o.noPesPrefix).trim() !== '') ? String(o.noPesPrefix).trim() : '01';
        var noPesMode = o.noPesMode || 'auto';
        var distributionMode = o.distributionMode || 'per_kelas';
        var splitRightOffset = Boolean(o.splitRightOffset);

        var rawStudents = Array.isArray(o.students) ? o.students : [];
        var selectedSet = null;
        if (Array.isArray(o.selectedClasses) && o.selectedClasses.length) {
            selectedSet = {};
            o.selectedClasses.forEach(function (c) {
                selectedSet[String(c || '').trim().toLowerCase()] = true;
            });
        }

        var filtered = rawStudents
            .map(normalizeStudent)
            .filter(function (s) {
                if (!s.nama) return false;
                if (o.onlyActive !== false && s.status && s.status.toLowerCase() !== 'aktif') return false;
                if (selectedSet && !selectedSet[s.kelas.toLowerCase()]) return false;
                return true;
            });

        // Group by class preserving selectedClasses order
        var classOrder = [];
        var classMap = {};
        if (Array.isArray(o.selectedClasses) && o.selectedClasses.length) {
            o.selectedClasses.forEach(function (c) {
                var key = String(c || '').trim();
                if (key && !classMap[key.toLowerCase()]) {
                    classMap[key.toLowerCase()] = { name: key, list: [] };
                    classOrder.push(key.toLowerCase());
                }
            });
        }
        filtered.forEach(function (s) {
            var k = (s.kelas || 'Tanpa Kelas').toLowerCase();
            if (!classMap[k]) {
                classMap[k] = { name: s.kelas || 'Tanpa Kelas', list: [] };
                classOrder.push(k);
            }
            classMap[k].list.push(s);
        });
        classOrder.forEach(function (k) {
            classMap[k].list = sortStudentsAlpha(classMap[k].list);
        });

        var roomBuckets = []; // Each bucket: { left: [], right: [], flat: [], paired: boolean }

        if (!filtered.length) {
            return {
                cols: cols,
                rows: rows,
                seatsPerDesk: seatsPerDesk,
                deskCount: deskCount,
                roomCapacity: roomCapacity,
                totalParticipants: 0,
                rooms: [],
                participants: []
            };
        }

        if (distributionMode === 'silang_kelas' && classOrder.length >= 2) {
            var activeClasses = classOrder.filter(function (k) { return classMap[k].list.length > 0; });
            if (seatsPerDesk === 2) {
                // Sort largest classes first, then split pool cleanly at midpoint:
                // guarantees balanced left/right pools (|L - R| <= 1) AND zero same-class deskmates whenever maxClass <= ceil(N/2)
                var sortedBySize = activeClasses.slice().sort(function (a, b) {
                    return classMap[b].list.length - classMap[a].list.length;
                });
                var combined = [];
                sortedBySize.forEach(function (k) {
                    combined = combined.concat(classMap[k].list);
                });
                var mid = Math.ceil(combined.length / 2);
                var leftPool = combined.slice(0, mid);
                var rightPool = combined.slice(mid);
                var numRooms = Math.ceil(leftPool.length / deskCount);
                for (var rIdx = 0; rIdx < numRooms; rIdx++) {
                    roomBuckets.push({
                        paired: true,
                        left: leftPool.slice(rIdx * deskCount, (rIdx + 1) * deskCount),
                        right: rightPool.slice(rIdx * deskCount, (rIdx + 1) * deskCount)
                    });
                }
            } else {
                // Round-robin interleave classes for 1 seat per desk
                var interleaved = [];
                var maxLen = 0;
                activeClasses.forEach(function (k) {
                    if (classMap[k].list.length > maxLen) maxLen = classMap[k].list.length;
                });
                for (var ii = 0; ii < maxLen; ii++) {
                    for (var ci2 = 0; ci2 < activeClasses.length; ci2++) {
                        var stuItem = classMap[activeClasses[ci2]].list[ii];
                        if (stuItem) interleaved.push(stuItem);
                    }
                }
                var rrRooms = Math.ceil(interleaved.length / roomCapacity);
                for (var rr = 0; rr < rrRooms; rr++) {
                    roomBuckets.push({
                        paired: false,
                        flat: interleaved.slice(rr * roomCapacity, (rr + 1) * roomCapacity)
                    });
                }
            }
        } else if (distributionMode === 'per_kelas') {
            classOrder.forEach(function (k) {
                var list = classMap[k].list;
                if (!list.length) return;
                var chunks = Math.ceil(list.length / roomCapacity);
                for (var ci = 0; ci < chunks; ci++) {
                    var slice = list.slice(ci * roomCapacity, (ci + 1) * roomCapacity);
                    if (seatsPerDesk === 2) {
                        var half = Math.ceil(slice.length / 2);
                        roomBuckets.push({
                            paired: true,
                            left: slice.slice(0, half),
                            right: slice.slice(half)
                        });
                    } else {
                        roomBuckets.push({ paired: false, flat: slice });
                    }
                }
            });
        } else {
            // auto_kapasitas: combine all classes sequentially in classOrder
            var allFlat = [];
            classOrder.forEach(function (k) {
                allFlat = allFlat.concat(classMap[k].list);
            });
            var totalRooms = Math.ceil(allFlat.length / roomCapacity);
            for (var ri = 0; ri < totalRooms; ri++) {
                var rSlice = allFlat.slice(ri * roomCapacity, (ri + 1) * roomCapacity);
                if (!rSlice.length) continue;
                if (seatsPerDesk === 2) {
                    var rHalf = Math.ceil(rSlice.length / 2);
                    roomBuckets.push({
                        paired: true,
                        left: rSlice.slice(0, rHalf),
                        right: rSlice.slice(rHalf)
                    });
                } else {
                    roomBuckets.push({ paired: false, flat: rSlice });
                }
            }
        }

        function formatNoPes(student, roomIndex, seqNum) {
            if (noPesMode === 'nis') return student.nis || student.nisn || (noPesPrefix + '-' + roomIndex + '-' + padNum(seqNum, 3));
            if (noPesMode === 'nisn') return student.nisn || student.nis || (noPesPrefix + '-' + roomIndex + '-' + padNum(seqNum, 3));
            return noPesPrefix + '-' + roomIndex + '-' + padNum(seqNum, 3);
        }

        var gridMap = buildDeskGridMap(cols, rows, deskOrder);
        var rooms = [];
        var allParticipants = [];

        roomBuckets.forEach(function (bucket, idx) {
            var roomNum = idx + 1;
            var roomCode = roomPrefix + roomNum;
            var roomNumPadded = padNum(roomNum, 2);
            var desksByNo = {};
            var roomParticipants = [];

            for (var d = 1; d <= deskCount; d++) {
                var seats = [];
                if (seatsPerDesk === 2) {
                    var stuL = bucket.paired ? (bucket.left[d - 1] || null) : null;
                    var stuR = bucket.paired ? (bucket.right[d - 1] || null) : null;

                    if (stuL) {
                        var seqL = splitRightOffset ? d : ((d - 1) * 2 + 1);
                        var itemL = Object.assign({}, stuL, {
                            roomNum: roomNum,
                            roomCode: roomCode,
                            roomNumPadded: roomNumPadded,
                            deskNo: d,
                            seatSide: 'L',
                            noPeserta: formatNoPes(stuL, roomNum, seqL)
                        });
                        seats.push(itemL);
                        roomParticipants.push(itemL);
                    } else {
                        seats.push(null);
                    }

                    if (stuR) {
                        var seqR = splitRightOffset ? (100 + d) : ((d - 1) * 2 + 2);
                        var itemR = Object.assign({}, stuR, {
                            roomNum: roomNum,
                            roomCode: roomCode,
                            roomNumPadded: roomNumPadded,
                            deskNo: d,
                            seatSide: 'R',
                            noPeserta: formatNoPes(stuR, roomNum, seqR)
                        });
                        seats.push(itemR);
                        roomParticipants.push(itemR);
                    } else {
                        seats.push(null);
                    }
                } else {
                    var stuS = bucket.flat ? (bucket.flat[d - 1] || null) : null;
                    if (stuS) {
                        var itemS = Object.assign({}, stuS, {
                            roomNum: roomNum,
                            roomCode: roomCode,
                            roomNumPadded: roomNumPadded,
                            deskNo: d,
                            seatSide: 'S',
                            noPeserta: formatNoPes(stuS, roomNum, d)
                        });
                        seats.push(itemS);
                        roomParticipants.push(itemS);
                    } else {
                        seats.push(null);
                    }
                }
                desksByNo[d] = { deskNo: d, seats: seats };
            }

            // Build desk list in visual grid order (row-by-row for CSS Grid)
            var visualDesks = gridMap.map(function (cell) {
                return desksByNo[cell.deskNo];
            });

            // Collect classes in this room
            var roomClasses = [];
            roomParticipants.forEach(function (p) {
                if (p.kelas && roomClasses.indexOf(p.kelas) === -1) roomClasses.push(p.kelas);
            });

            rooms.push({
                roomNum: roomNum,
                roomCode: roomCode,
                roomNumPadded: roomNumPadded,
                participantCount: roomParticipants.length,
                capacity: roomCapacity,
                cols: cols,
                rows: rows,
                seatsPerDesk: seatsPerDesk,
                classes: roomClasses,
                visualDesks: visualDesks,
                participants: roomParticipants
            });
            allParticipants = allParticipants.concat(roomParticipants);
        });

        return {
            cols: cols,
            rows: rows,
            seatsPerDesk: seatsPerDesk,
            deskCount: deskCount,
            roomCapacity: roomCapacity,
            totalParticipants: allParticipants.length,
            rooms: rooms,
            participants: allParticipants
        };
    }

    /**
     * 1. Build A4 Landscape HTML pages for DENAH TEMPAT DUDUK (1 room = 1 page)
     */
    function buildDenahPages(opts) {
        var o = opts || {};
        var plan = o.plan || buildRoomPlan(o);
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var logos = resolveLogoPair(sekolah, instansiMeta);
        var namaSekolah = String(o.namaSekolah || resolveLembagaName(sekolah, instansiMeta, o.instansi)).trim();
        var judulUjian = String(o.judulUjian || 'PENILAIAN AKHIR SEMESTER').trim();
        var tahunPelajaran = String(o.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027').trim();
        var doorPos = (o.doorPosition === 'left') ? 'is-left' : 'is-right';
        var filterRoom = o.filterRoom ? String(o.filterRoom).trim() : '';

        var targetRooms = filterRoom
            ? plan.rooms.filter(function (r) { return r.roomCode === filterRoom || String(r.roomNum) === filterRoom; })
            : plan.rooms;

        var isDense = plan.cols >= 5 || plan.rows >= 6;
        var gridStyle = 'grid-template-columns: repeat(' + plan.cols + ', minmax(0, 1fr)); grid-template-rows: repeat(' + plan.rows + ', minmax(0, 1fr));';

        return targetRooms.map(function (room) {
            var desksHtml = room.visualDesks.map(function (desk) {
                var seatsHtml = desk.seats.map(function (stu) {
                    if (!stu) {
                        return '<div class="ur-seat"><span class="ur-seat-empty">Kosong</span></div>';
                    }
                    var nisDisp = stu.nis || stu.nisn || '-';
                    return '<div class="ur-seat">' +
                        '<div class="ur-seat-nis">' + esc(nisDisp) + '</div>' +
                        '<div class="ur-seat-nopes">' + esc(stu.noPeserta) + '</div>' +
                        '<div class="ur-seat-nama">' + esc(stu.nama) + '</div>' +
                        '<div class="ur-seat-kelas">' + esc(stu.kelas || '-') + '</div>' +
                    '</div>';
                }).join('');

                return '<div class="ur-desk">' +
                    '<div class="ur-desk-badge">MEJA ' + desk.deskNo + '</div>' +
                    '<div class="ur-desk-seats' + (room.seatsPerDesk === 1 ? ' is-single' : '') + '">' + seatsHtml + '</div>' +
                '</div>';
            }).join('');

            return '<div class="ur-page ur-page-landscape ur-denah-page">' +
                '<div class="ur-denah-kop">' +
                    '<div class="ur-denah-logo-box">' + buildSafeImgTag(logos.kiri, '', logos.defaultKiri) + '</div>' +
                    '<div class="ur-denah-kop-center">' +
                        '<div class="ur-denah-title-1">DENAH TEMPAT DUDUK ' + esc(judulUjian) + '</div>' +
                        '<div class="ur-denah-title-2">' + esc(namaSekolah) + '</div>' +
                        '<div class="ur-denah-title-3">TAHUN AJARAN ' + esc(tahunPelajaran) + '</div>' +
                    '</div>' +
                    '<div class="ur-denah-logo-box">' + buildSafeImgTag(logos.kanan, '', logos.defaultKanan) + '</div>' +
                '</div>' +
                '<div class="ur-denah-infobar">' +
                    '<div class="ur-denah-count">Jumlah Peserta: ' + room.participantCount + '</div>' +
                    '<div class="ur-denah-room-badge">' + esc(room.roomCode) + '</div>' +
                '</div>' +
                '<div class="ur-denah-front">' +
                    '<div class="ur-denah-pengawas">MEJA PENGAWAS</div>' +
                    '<div class="ur-denah-pintu ' + doorPos + '"><span>PINTU</span>' + (getDoorIconDataUri() ? '<img src="' + getDoorIconDataUri() + '" alt="">' : '') + '</div>' +
                '</div>' +
                '<div class="ur-denah-grid' + (isDense ? ' is-dense' : '') + '" style="' + gridStyle + '">' +
                    desksHtml +
                '</div>' +
            '</div>';
        });
    }

    /**
     * 2. Build A4 Portrait HTML pages for KARTU NOMOR MEJA (2 cols x 7 rows = 14 cards/page)
     */
    function buildKartuMejaPages(opts) {
        var o = opts || {};
        var plan = o.plan || buildRoomPlan(o);
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var logos = resolveLogoPair(sekolah, instansiMeta);
        var namaSekolah = String(o.namaSekolah || resolveLembagaName(sekolah, instansiMeta, o.instansi)).trim();
        var judulUjian = String(o.judulUjian || 'PENILAIAN AKHIR SEMESTER').trim();
        var tahunPelajaran = String(o.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027').trim();
        var showDeskNo = Boolean(o.showDeskNoOnCard);
        var filterRoom = o.filterRoom ? String(o.filterRoom).trim() : '';

        var list = filterRoom
            ? plan.participants.filter(function (p) { return p.roomCode === filterRoom || String(p.roomNum) === filterRoom; })
            : plan.participants;

        var CARDS_PER_PAGE = 14;
        var pages = [];
        for (var i = 0; i < list.length; i += CARDS_PER_PAGE) {
            var chunk = list.slice(i, i + CARDS_PER_PAGE);
            var cellsHtml = '';
            for (var c = 0; c < CARDS_PER_PAGE; c++) {
                var p = chunk[c];
                if (!p) {
                    cellsHtml += '<div class="ur-km-cell"></div>';
                    continue;
                }
                var nisDisp = p.nis || p.nisn || '-';
                cellsHtml += '<div class="ur-km-cell">' +
                    '<div class="ur-km-card">' +
                        '<div class="ur-km-head">' +
                            '<div class="ur-km-logo">' + buildSafeImgTag(logos.kiri, '', logos.defaultKiri) + '</div>' +
                            '<div class="ur-km-head-text">' +
                                '<div class="ur-km-title-1">KARTU MEJA ' + esc(judulUjian) + '</div>' +
                                '<div class="ur-km-title-2">' + esc(namaSekolah) + '</div>' +
                                '<div class="ur-km-title-3">TAHUN AJARAN ' + esc(tahunPelajaran) + '</div>' +
                            '</div>' +
                            '<div class="ur-km-logo">' + buildSafeImgTag(logos.kanan, '', logos.defaultKanan) + '</div>' +
                        '</div>' +
                        '<div class="ur-km-body">' +
                            '<div class="ur-km-room-box">' +
                                '<div class="ur-km-room-code">' + esc(p.roomCode) + '</div>' +
                                (showDeskNo ? '<div class="ur-km-desk-sub">MEJA ' + p.deskNo + '</div>' : '') +
                            '</div>' +
                            '<table class="ur-km-info">' +
                                '<tr class="is-nopes"><td class="ur-km-lbl">NO. PES</td><td class="ur-km-col">:</td><td class="ur-km-val">' + esc(p.noPeserta) + '</td></tr>' +
                                '<tr><td class="ur-km-lbl">NIS</td><td class="ur-km-col">:</td><td class="ur-km-val">' + esc(nisDisp) + '</td></tr>' +
                                '<tr class="is-nama"><td class="ur-km-lbl">NAMA</td><td class="ur-km-col">:</td><td class="ur-km-val">' + esc(p.nama) + '</td></tr>' +
                                '<tr><td class="ur-km-lbl">KELAS</td><td class="ur-km-col">:</td><td class="ur-km-val">' + esc(p.kelas || '-') + '</td></tr>' +
                            '</table>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }

            pages.push(
                '<div class="ur-page ur-page-portrait ur-meja-page">' +
                    '<div class="ur-meja-grid-wrap">' +
                        '<span class="ur-cut-label-top">&#9986; potong</span>' +
                        '<span class="ur-cut-label-mid">&#9986;</span>' +
                        cellsHtml +
                    '</div>' +
                '</div>'
            );
        }
        return pages;
    }

    /**
     * 3. Build A4 Portrait HTML pages for KARTU PESERTA UJIAN (2 cols x 5 rows = 10 cards/page)
     */
    function buildKartuPesertaPages(opts) {
        var o = opts || {};
        var plan = o.plan || buildRoomPlan(o);
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var logos = resolveLogoPair(sekolah, instansiMeta);
        var namaSekolah = String(o.namaSekolah || resolveLembagaName(sekolah, instansiMeta, o.instansi)).trim();
        var judulUjian = String(o.judulUjian || 'PENILAIAN AKHIR SEMESTER').trim();
        var tahunPelajaran = String(o.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027').trim();
        var tempat = String(o.tempatCetak || sekolah.tempatTtdRaport || sekolah.raportSubLokasi || 'Kota').trim();
        var tglCetak = formatTanggalIndonesia(o.tanggalCetak || sekolah.tanggalRaport || new Date());
        var pimpinan = resolvePimpinanInfo(sekolah, o.instansi);
        var showTtd = o.showTtd !== false;
        var ttdImg = showTtd ? (sekolah.sertifikatTtdKananImg || '') : '';
        var stampImg = showTtd ? (sekolah.sertifikatStempelImg || '') : '';
        var theme = o.kartuTheme || 'hijau';
        var waveUri = buildKartuWaveDataUri(theme);
        var barBg = getKartuBarBg(theme);
        var filterRoom = o.filterRoom ? String(o.filterRoom).trim() : '';

        var list = filterRoom
            ? plan.participants.filter(function (p) { return p.roomCode === filterRoom || String(p.roomNum) === filterRoom; })
            : plan.participants;

        var CARDS_PER_PAGE = 10;
        var pages = [];
        for (var i = 0; i < list.length; i += CARDS_PER_PAGE) {
            var chunk = list.slice(i, i + CARDS_PER_PAGE);
            var cardsHtml = '';

            for (var c = 0; c < CARDS_PER_PAGE; c++) {
                var p = chunk[c];
                if (!p) {
                    cardsHtml += '<div></div>';
                    continue;
                }
                var barcodeUri = generateCode128DataUrl(p.noPeserta);
                var photoHtml = p.foto
                    ? buildSafeImgTag(p.foto, '', '')
                    : '<span class="ur-kp-photo-placeholder">Pas Foto<br>3 &times; 4</span>';

                cardsHtml += '<div class="ur-kp-card ur-kp-theme-' + esc(theme) + '">' +
                    '<div class="ur-kp-head">' +
                        '<img class="ur-kp-wave-bg" src="' + waveUri + '" alt="">' +
                        '<div class="ur-kp-logo ur-kp-logo-left">' + buildSafeImgTag(logos.kiri, '', logos.defaultKiri) + '</div>' +
                        '<div class="ur-kp-head-text">' +
                            '<div class="ur-kp-head-line1">KARTU PESERTA ' + esc(judulUjian) + '</div>' +
                            '<div class="ur-kp-head-line2">TAHUN PELAJARAN ' + esc(tahunPelajaran) + '</div>' +
                        '</div>' +
                        '<div class="ur-kp-logo ur-kp-logo-right">' + buildSafeImgTag(logos.kanan, '', logos.defaultKanan) + '</div>' +
                    '</div>' +
                    '<div class="ur-kp-mid">' +
                        '<div class="ur-kp-photo">' + photoHtml + '</div>' +
                        '<div class="ur-kp-info-wrap">' +
                            '<table class="ur-kp-info">' +
                                '<tr class="is-strong"><td class="ur-kp-lbl">No. Peserta</td><td class="ur-kp-col">:</td><td class="ur-kp-val">' + esc(p.noPeserta) + '</td></tr>' +
                                '<tr class="is-strong"><td class="ur-kp-lbl">Nama</td><td class="ur-kp-col">:</td><td class="ur-kp-val">' + esc(p.nama) + '</td></tr>' +
                                '<tr><td class="ur-kp-lbl">Tmp &amp; Tgl Lahir</td><td class="ur-kp-col">:</td><td class="ur-kp-val">' + esc(formatTtl(p.tempat_lahir, p.tanggal_lahir)) + '</td></tr>' +
                                '<tr><td class="ur-kp-lbl">Madrasah</td><td class="ur-kp-col">:</td><td class="ur-kp-val">' + esc(namaSekolah) + '</td></tr>' +
                                '<tr><td class="ur-kp-lbl">Kelas / Meja</td><td class="ur-kp-col">:</td><td class="ur-kp-val">' + esc((p.kelas || '-') + ' (Meja ' + p.deskNo + ')') + '</td></tr>' +
                            '</table>' +
                        '</div>' +
                        '<div class="ur-kp-room-col">' +
                            '<span class="ur-kp-role-tag">Peserta</span>' +
                            '<div class="ur-kp-room-box">' +
                                '<span class="ur-kp-room-lbl">RUANG</span>' +
                                '<span class="ur-kp-room-num">' + esc(p.roomNumPadded) + '</span>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="ur-kp-foot">' +
                        '<div class="ur-kp-barcode-wrap">' +
                            '<div class="ur-kp-barcode-banner" style="--ur-kp-bar-bg:' + barBg + ';">Nomor Peserta</div>' +
                            '<img class="ur-kp-barcode-img" src="' + barcodeUri + '" alt="' + esc(p.noPeserta) + '">' +
                        '</div>' +
                        '<div class="ur-kp-sign">' +
                            '<div class="ur-kp-sign-date">' + esc(tempat) + ', ' + esc(tglCetak) + '</div>' +
                            '<div class="ur-kp-sign-role">' + esc(pimpinan.jabatan) + ',</div>' +
                            '<div class="ur-kp-sign-space">' +
                                (stampImg ? buildSafeImgTag(stampImg, 'ur-kp-stamp-img', '') : '') +
                                (ttdImg ? buildSafeImgTag(ttdImg, 'ur-kp-sign-img', '') : '') +
                            '</div>' +
                            '<div class="ur-kp-sign-name">' + esc(pimpinan.nama) + '</div>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }

            pages.push(
                '<div class="ur-page ur-page-portrait ur-kartu-page">' +
                    '<div class="ur-kartu-grid">' + cardsHtml + '</div>' +
                '</div>'
            );
        }
        return pages;
    }

    function openPreviewWithRaportEngine(pages, orientation, title, fileName, metaText, modalTitle) {
        if (!window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.openCustomPreview !== 'function') {
            if (typeof Swal !== 'undefined') Swal.fire('Error', 'Modul pratinjau PDF belum siap. Muat ulang halaman.', 'error');
            return;
        }
        if (!pages || !pages.length) {
            if (typeof Swal !== 'undefined') Swal.fire('Data Kosong', 'Belum ada peserta ujian untuk dicetak. Pilih minimal satu kelas yang memiliki siswa aktif.', 'info');
            return;
        }
        window.BU_RAPORT_PDF.openCustomPreview(
            {
                title: title,
                fileName: fileName,
                orientation: orientation,
                pagesHtml: pages
            },
            metaText,
            modalTitle
        );
    }

    function openDenahPreview(opts) {
        var pages = buildDenahPages(opts);
        var slug = String((opts && opts.judulUjian) || 'Ujian').replace(/[^a-zA-Z0-9]+/g, '_');
        var roomTag = (opts && opts.filterRoom) ? ('_' + String(opts.filterRoom).replace(/[^a-zA-Z0-9]+/g, '_')) : '';
        openPreviewWithRaportEngine(
            pages,
            'landscape',
            'Denah Tempat Duduk ' + ((opts && opts.judulUjian) || ''),
            'Denah_Ruang_' + slug + roomTag + '.pdf',
            'Denah Ruang A4 Landscape | ' + pages.length + ' ruang (' + pages.length + ' halaman)',
            'Pratinjau Denah Tempat Duduk (A4 Landscape)'
        );
    }

    function openKartuMejaPreview(opts) {
        var pages = buildKartuMejaPages(opts);
        var slug = String((opts && opts.judulUjian) || 'Ujian').replace(/[^a-zA-Z0-9]+/g, '_');
        var roomTag = (opts && opts.filterRoom) ? ('_' + String(opts.filterRoom).replace(/[^a-zA-Z0-9]+/g, '_')) : '';
        openPreviewWithRaportEngine(
            pages,
            'portrait',
            'Kartu Nomor Meja ' + ((opts && opts.judulUjian) || ''),
            'Kartu_Nomor_Meja_' + slug + roomTag + '.pdf',
            'Kartu Nomor Meja A4 Portrait (14 kartu/halaman) | ' + pages.length + ' halaman',
            'Pratinjau Kartu Nomor Meja (A4 Portrait)'
        );
    }

    function openKartuPesertaPreview(opts) {
        var pages = buildKartuPesertaPages(opts);
        var slug = String((opts && opts.judulUjian) || 'Ujian').replace(/[^a-zA-Z0-9]+/g, '_');
        var roomTag = (opts && opts.filterRoom) ? ('_' + String(opts.filterRoom).replace(/[^a-zA-Z0-9]+/g, '_')) : '';
        openPreviewWithRaportEngine(
            pages,
            'portrait',
            'Kartu Peserta Ujian ' + ((opts && opts.judulUjian) || ''),
            'Kartu_Peserta_Ujian_' + slug + roomTag + '.pdf',
            'Kartu Peserta Ujian A4 Portrait (10 kartu/halaman) | ' + pages.length + ' halaman',
            'Pratinjau Kartu Peserta Ujian (A4 Portrait)'
        );
    }

    // =========================================================================
    // 4. KARTU PANITIA UJIAN (FRONT + BACK CANVAS ARTWORK + QR CODE)
    // =========================================================================
    function getPanitiaSilhouetteDataUri() {
        if (AVATAR_SILHOUETTE_CACHE) return AVATAR_SILHOUETTE_CACHE;
        try {
            var c = document.createElement('canvas');
            c.width = 240;
            c.height = 288;
            var ctx = c.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#dce3ee';
                ctx.fillRect(0, 0, 240, 288);
                // Shoulders / formal blazer
                ctx.fillStyle = '#8b95a5';
                ctx.beginPath();
                ctx.moveTo(22, 288);
                ctx.quadraticCurveTo(30, 206, 86, 188);
                ctx.lineTo(154, 188);
                ctx.quadraticCurveTo(210, 206, 218, 288);
                ctx.closePath();
                ctx.fill();
                // Shirt V-neck & tie
                ctx.fillStyle = '#e5eaf2';
                ctx.beginPath();
                ctx.moveTo(96, 188);
                ctx.lineTo(120, 246);
                ctx.lineTo(144, 188);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#6b7280';
                ctx.beginPath();
                ctx.moveTo(114, 198);
                ctx.lineTo(126, 198);
                ctx.lineTo(123, 246);
                ctx.lineTo(117, 246);
                ctx.closePath();
                ctx.fill();
                // Neck & Head
                ctx.fillStyle = '#9ca3af';
                ctx.fillRect(102, 160, 36, 32);
                ctx.beginPath();
                ctx.ellipse(120, 114, 42, 52, 0, 0, Math.PI * 2);
                ctx.fill();
                AVATAR_SILHOUETTE_CACHE = c.toDataURL('image/png');
                return AVATAR_SILHOUETTE_CACHE;
            }
        } catch (e) {}
        return '';
    }

    function getPanitiaCircleIconUri(kind) {
        if (PANITIA_ICON_CACHE[kind]) return PANITIA_ICON_CACHE[kind];
        try {
            var c = document.createElement('canvas');
            c.width = 64;
            c.height = 64;
            var ctx = c.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, 64, 64);
                ctx.fillStyle = '#0b4a2a';
                ctx.beginPath();
                ctx.arc(32, 32, 30, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 3.2;

                if (kind === 'calendar') {
                    ctx.strokeRect(17, 21, 30, 25);
                    ctx.fillRect(17, 21, 30, 7);
                    ctx.fillRect(23, 15, 4, 8);
                    ctx.fillRect(37, 15, 4, 8);
                    for (var r = 0; r < 2; r++) {
                        for (var col = 0; col < 3; col++) {
                            ctx.fillRect(22 + col * 8, 32 + r * 7, 4, 4);
                        }
                    }
                } else if (kind === 'pin') {
                    ctx.beginPath();
                    ctx.arc(32, 26, 11, Math.PI, 0, false);
                    ctx.lineTo(32, 49);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = '#0b4a2a';
                    ctx.beginPath();
                    ctx.arc(32, 26, 4.5, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    // Graduation cap
                    ctx.beginPath();
                    ctx.moveTo(32, 18);
                    ctx.lineTo(50, 27);
                    ctx.lineTo(32, 36);
                    ctx.lineTo(14, 27);
                    ctx.closePath();
                    ctx.fill();
                    ctx.beginPath();
                    ctx.moveTo(21, 32);
                    ctx.lineTo(21, 41);
                    ctx.quadraticCurveTo(32, 47, 43, 41);
                    ctx.lineTo(43, 32);
                    ctx.stroke();
                }
                PANITIA_ICON_CACHE[kind] = c.toDataURL('image/png');
                return PANITIA_ICON_CACHE[kind];
            }
        } catch (e) {}
        return '';
    }

    function getPanitiaCardBgUri(side) {
        var key = side || 'front';
        if (PANITIA_BG_CACHE[key]) return PANITIA_BG_CACHE[key];
        try {
            var W = 516; // 86mm @ ~152dpi
            var H = 756; // 126mm
            var c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            var ctx = c.getContext('2d');
            if (!ctx) return '';

            // White card canvas
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, W, H);

            // Subtle diagonal sheen lines across body
            ctx.fillStyle = '#F3F6F4';
            ctx.beginPath();
            ctx.moveTo(0, 340); ctx.lineTo(W, 130); ctx.lineTo(W, 200); ctx.lineTo(0, 410); ctx.closePath(); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, 520); ctx.lineTo(W, 310); ctx.lineTo(W, 365); ctx.lineTo(0, 575); ctx.closePath(); ctx.fill();

            var goldGrad = ctx.createLinearGradient(0, 0, W, 0);
            goldGrad.addColorStop(0, '#B8860B');
            goldGrad.addColorStop(0.5, '#F2C94C');
            goldGrad.addColorStop(1, '#C59217');

            if (key === 'front') {
                // Top-left gold accent ribbon
                ctx.fillStyle = goldGrad;
                ctx.beginPath();
                ctx.moveTo(0, 0); ctx.lineTo(290, 0); ctx.lineTo(0, 210); ctx.closePath(); ctx.fill();
                // White thin separator
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.moveTo(0, 0); ctx.lineTo(278, 0); ctx.lineTo(0, 198); ctx.closePath(); ctx.fill();
                // Top-left emerald geometric layers
                ctx.fillStyle = '#15693B';
                ctx.beginPath();
                ctx.moveTo(0, 0); ctx.lineTo(268, 0); ctx.lineTo(0, 190); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#083A21';
                ctx.beginPath();
                ctx.moveTo(0, 0); ctx.lineTo(185, 0); ctx.lineTo(0, 136); ctx.closePath(); ctx.fill();

                // Gold laurel arcs behind school logo
                ctx.strokeStyle = '#D4A017';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(W / 2 - 48, 120, 46, 0.55 * Math.PI, 1.35 * Math.PI);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(W / 2 + 48, 120, 46, -0.35 * Math.PI, 0.45 * Math.PI);
                ctx.stroke();

                // Bottom-right diagonal gold + emerald ribbons
                ctx.fillStyle = goldGrad;
                ctx.beginPath();
                ctx.moveTo(W, H - 205); ctx.lineTo(W, H); ctx.lineTo(250, H); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.moveTo(W, H - 190); ctx.lineTo(W, H); ctx.lineTo(270, H); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#0B4A2A';
                ctx.beginPath();
                ctx.moveTo(W, H - 180); ctx.lineTo(W, H); ctx.lineTo(282, H); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#07331C';
                ctx.beginPath();
                ctx.moveTo(W, H - 108); ctx.lineTo(W, H); ctx.lineTo(368, H); ctx.closePath(); ctx.fill();

                // Bottom-left gold + emerald angular trim bar
                ctx.fillStyle = goldGrad;
                ctx.beginPath();
                ctx.moveTo(0, H - 64); ctx.lineTo(54, H - 64); ctx.lineTo(106, H - 38); ctx.lineTo(335, H - 38);
                ctx.lineTo(315, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#0B4A2A';
                ctx.beginPath();
                ctx.moveTo(0, H - 30); ctx.lineTo(300, H - 30); ctx.lineTo(284, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
            } else {
                // BACK SIDE: Top-left emerald + top-right gold/emerald sweep
                ctx.fillStyle = '#083A21';
                ctx.beginPath();
                ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 42);
                ctx.quadraticCurveTo(280, 52, 0, 178); ctx.closePath(); ctx.fill();

                ctx.fillStyle = '#15693B';
                ctx.beginPath();
                ctx.moveTo(0, 130); ctx.quadraticCurveTo(160, 74, 340, 62);
                ctx.lineTo(W, 38); ctx.lineTo(W, 56); ctx.quadraticCurveTo(200, 92, 0, 186); ctx.closePath(); ctx.fill();

                // Top-right metallic gold slash
                ctx.fillStyle = goldGrad;
                ctx.beginPath();
                ctx.moveTo(W - 95, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 42); ctx.lineTo(W - 140, 82); ctx.lineTo(W - 178, 82); ctx.closePath(); ctx.fill();

                // Decorative triple gold side strokes behind back header pill
                ctx.fillStyle = goldGrad;
                [122, 130, 138].forEach(function (yy, i) {
                    var pad = i === 1 ? 30 : 44;
                    ctx.fillRect(pad, yy, 58, 3);
                    ctx.fillRect(W - pad - 58, yy, 58, 3);
                });

                // Bottom sweeping emerald & metallic gold wave
                ctx.fillStyle = goldGrad;
                ctx.beginPath();
                ctx.moveTo(0, H - 22);
                ctx.quadraticCurveTo(190, H - 78, 355, H - 64);
                ctx.quadraticCurveTo(445, H - 56, W, H - 122);
                ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

                ctx.fillStyle = '#0B4A2A';
                ctx.beginPath();
                ctx.moveTo(0, H - 10);
                ctx.quadraticCurveTo(192, H - 66, 358, H - 50);
                ctx.quadraticCurveTo(448, H - 42, W, H - 106);
                ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

                ctx.fillStyle = '#07331C';
                ctx.beginPath();
                ctx.moveTo(110, H);
                ctx.quadraticCurveTo(320, H - 44, W, H - 72);
                ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
            }

            // Lanyard punch-hole slot guide at top center
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 2.2;
            var sw = 104, sh = 24, sx = (W - sw) / 2, sy = 22, sr = 12;
            ctx.beginPath();
            ctx.moveTo(sx + sr, sy);
            ctx.lineTo(sx + sw - sr, sy);
            ctx.arcTo(sx + sw, sy, sx + sw, sy + sr, sr);
            ctx.lineTo(sx + sw, sy + sh - sr);
            ctx.arcTo(sx + sw, sy + sh, sx + sw - sr, sy + sh, sr);
            ctx.lineTo(sx + sr, sy + sh);
            ctx.arcTo(sx, sy + sh, sx, sy + sh - sr, sr);
            ctx.lineTo(sx, sy + sr);
            ctx.arcTo(sx, sy, sx + sr, sy, sr);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            PANITIA_BG_CACHE[key] = c.toDataURL('image/png');
            return PANITIA_BG_CACHE[key];
        } catch (e) {
            return '';
        }
    }

    function isPublicVerifyHost(loc) {
        if (!loc || !loc.protocol || !loc.hostname) return false;
        if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return false;
        var host = String(loc.hostname).toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return false;
        if (/\.googleusercontent\.com$/i.test(host) || host === 'script.google.com') return false;
        if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return false;
        return true;
    }

    function fnv1aHex(str) {
        var h = 0x811c9dc5;
        var s = String(str || '');
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
        }
        return ('00000000' + h.toString(16)).slice(-6);
    }

    function cleanField(val, maxLen) {
        var s = String(val || '').replace(/[|~\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
        return (maxLen && s.length > maxLen) ? s.slice(0, maxLen).trim() : s;
    }

    function buildPanitiaVerifyUrl(info) {
        var origin = 'https://bank-soal-bu.pages.dev';
        var baseDir = '/';
        try {
            if (isPublicVerifyHost(window.location)) {
                origin = window.location.origin;
                baseDir = String(window.location.pathname || '/').replace(/\/[^/]*$/, '/');
            }
        } catch (e) {}

        var rawParts = [
            cleanField(info.kode, 18),
            cleanField(info.nama, 48).replace(/[,;:\-]+$/, '').trim(),
            cleanField(info.jabatan, 24),
            cleanField(info.sekolah, 36),
            cleanField(info.ujian, 24),
            cleanField(info.tp, 12),
            cleanField(info.pelaksanaan, 28)
        ];
        var core = rawParts.join('~');
        var sig = fnv1aHex('BU-PNT-2026:' + core);
        var token = encodeURIComponent(core + '~' + sig).replace(/%7E/gi, '~').replace(/%20/g, '+');
        return origin + baseDir + '?vp=' + token;
    }

    function parsePanitiaVerifyToken(rawToken) {
        try {
            var decoded = decodeURIComponent(String(rawToken || '').replace(/\+/g, ' '));
            var parts = decoded.split('~');
            if (parts.length < 8) return { valid: false, reason: 'Format kode verifikasi panitia tidak lengkap.' };
            var sig = parts[parts.length - 1];
            var core = parts.slice(0, 7).join('~');
            var expected = fnv1aHex('BU-PNT-2026:' + core);
            if (sig !== expected) {
                return { valid: false, reason: 'Tanda integritas QR Code tidak cocok atau telah dimodifikasi.' };
            }
            return {
                valid: true,
                panitia: {
                    kode: parts[0] || '-',
                    nama: parts[1] || '-',
                    jabatan: parts[2] || 'PANITIA',
                    sekolah: parts[3] || '-',
                    ujian: parts[4] || 'UJIAN SEMESTER',
                    tp: parts[5] || '-',
                    pelaksanaan: parts[6] || '-'
                }
            };
        } catch (e) {
            return { valid: false, reason: 'Kode QR panitia tidak dapat dibaca.' };
        }
    }

    function generateQrCodePng(text) {
        var str = String(text || 'PANITIA');
        try {
            if (typeof window.QRCode === 'function') {
                var host = document.createElement('div');
                host.style.position = 'fixed';
                host.style.left = '-9999px';
                host.style.top = '-9999px';
                document.body.appendChild(host);
                // Gunakan CorrectLevel.H jika pendek (<=110 char) atau Q (25% recovery, tetap aman untuk logo tengah 20% dan modul lebih longgar & mudah discan)
                var lvl = window.QRCode.CorrectLevel
                    ? (str.length <= 110 ? window.QRCode.CorrectLevel.H : window.QRCode.CorrectLevel.Q)
                    : 2;
                new window.QRCode(host, {
                    text: str,
                    width: 360,
                    height: 360,
                    colorDark: '#000000',
                    colorLight: '#FFFFFF',
                    correctLevel: lvl
                });
                var rawCanvas = host.querySelector('canvas');
                var rawImg = host.querySelector('img');
                var out = '';

                // Bungkus dengan quiet zone putih 22px di semua sisi (wajib ISO/IEC 18004 agar kamera HP & scanner langsung membaca!)
                var pad = 22;
                var padded = document.createElement('canvas');
                padded.width = 360 + pad * 2;
                padded.height = 360 + pad * 2;
                var pCtx = padded.getContext('2d');
                if (pCtx && rawCanvas) {
                    pCtx.fillStyle = '#FFFFFF';
                    pCtx.fillRect(0, 0, padded.width, padded.height);
                    pCtx.imageSmoothingEnabled = false;
                    pCtx.drawImage(rawCanvas, pad, pad, 360, 360);
                    out = padded.toDataURL('image/png');
                } else if (rawCanvas && typeof rawCanvas.toDataURL === 'function') {
                    out = rawCanvas.toDataURL('image/png');
                } else if (rawImg && rawImg.src) {
                    out = rawImg.src;
                }
                if (host.parentNode) host.parentNode.removeChild(host);
                if (out) return out;
            }
        } catch (e) {}
        if (window.BU_RAPORT_PDF && typeof window.BU_RAPORT_PDF.generateRaportQrDataUrl === 'function') {
            return window.BU_RAPORT_PDF.generateRaportQrDataUrl(str) || '';
        }
        return '';
    }

    /**
     * 4. Build A4 Portrait HTML pages for KARTU PANITIA UJIAN (2 panitia/halaman: Depan + Belakang)
     */
    function buildKartuPanitiaPages(opts) {
        var o = opts || {};
        var members = Array.isArray(o.members) ? o.members : [];
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var logos = resolveLogoPair(sekolah, instansiMeta);
        var namaSekolah = String(o.namaSekolah || resolveLembagaName(sekolah, instansiMeta, o.instansi)).trim();
        var judulUjian = String(o.judulUjian || 'UJIAN SEMESTER').trim();
        var tahunPelajaran = String(o.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027').trim();
        var pelaksanaan = String(o.pelaksanaan || '................................').trim();
        var tempat = String(o.tempatPelaksanaan || namaSekolah || '................................').trim();
        var motto = String(o.motto || ('Bersama Sukseskan ' + judulUjian + ' dengan Jujur dan Profesional')).trim();
        var idPrefix = String(o.idPrefix || 'PNT').trim().toUpperCase() || 'PNT';
        var tpShort = String(tahunPelajaran).replace(/[^0-9]/g, '').slice(0, 4) || String(new Date().getFullYear());

        var frontBg = getPanitiaCardBgUri('front');
        var backBg = getPanitiaCardBgUri('back');
        var defaultAvatar = getPanitiaSilhouetteDataUri();
        var icoCal = getPanitiaCircleIconUri('calendar');
        var icoPin = getPanitiaCircleIconUri('pin');
        var icoCap = getPanitiaCircleIconUri('cap');

        var PAIRS_PER_PAGE = 2;
        var pages = [];

        for (var i = 0; i < members.length; i += PAIRS_PER_PAGE) {
            var slice = members.slice(i, i + PAIRS_PER_PAGE);
            var pairsHtml = slice.map(function (m, localIdx) {
                var globalIdx = i + localIdx + 1;
                var nama = String(m.nama || 'NAMA PANITIA').trim();
                var jabatan = String(m.jabatan || 'PANITIA').trim() || 'PANITIA';
                var kodePanitia = String(m.kodePanitia || (idPrefix + '-' + tpShort + '-' + padNum(globalIdx, 3))).trim();
                var fotoSrc = String(m.foto || '').trim();
                var photoTag = fotoSrc
                    ? buildSafeImgTag(fotoSrc, '', defaultAvatar)
                    : '<img src="' + defaultAvatar + '" alt="">';

                var verifyUrl = buildPanitiaVerifyUrl({
                    kode: kodePanitia,
                    nama: nama,
                    jabatan: jabatan,
                    sekolah: namaSekolah,
                    ujian: judulUjian,
                    tp: tahunPelajaran,
                    pelaksanaan: pelaksanaan
                });
                var qrPng = generateQrCodePng(verifyUrl);

                return '<div class="ur-panitia-pair">' +
                    '<span class="ur-panitia-pair-label">&#9986; Depan &amp; Belakang: ' + esc(nama) + ' (' + esc(kodePanitia) + ')</span>' +
                    '<!-- SISI DEPAN -->' +
                    '<div class="ur-panitia-card">' +
                        (frontBg ? '<img class="ur-panitia-bg" src="' + frontBg + '" alt="">' : '') +
                        '<div class="ur-panitia-content">' +
                            '<div class="ur-pn-logo-wrap">' + buildSafeImgTag(logos.kanan, '', logos.defaultKanan) + '</div>' +
                            '<div class="ur-pn-school">' + esc(namaSekolah) + '</div>' +
                            '<div class="ur-pn-heading">PANITIA</div>' +
                            '<div class="ur-pn-pill-title">' + esc(judulUjian) + '</div>' +
                            '<div class="ur-pn-photo-frame">' + photoTag + '</div>' +
                            '<div class="ur-pn-name-box">' +
                                '<div class="ur-pn-name-text">' + esc(nama) + '</div>' +
                                '<div class="ur-pn-role-pill">' + esc(jabatan) + '</div>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<!-- SISI BELAKANG -->' +
                    '<div class="ur-panitia-card">' +
                        (backBg ? '<img class="ur-panitia-bg" src="' + backBg + '" alt="">' : '') +
                        '<div class="ur-panitia-content ur-pn-back-content">' +
                            '<div class="ur-pn-back-banner">' +
                                '<div class="ur-pn-back-banner-1">PANITIA</div>' +
                                '<div class="ur-pn-back-banner-2">' + esc(judulUjian) + '</div>' +
                            '</div>' +
                            '<div class="ur-pn-info-box">' +
                                '<div class="ur-pn-info-row">' +
                                    (icoCal ? '<img class="ur-pn-info-ico" src="' + icoCal + '" alt="">' : '') +
                                    '<span class="ur-pn-info-lbl">Pelaksanaan</span>' +
                                    '<span class="ur-pn-info-col">:</span>' +
                                    '<span class="ur-pn-info-val">' + esc(pelaksanaan) + '</span>' +
                                '</div>' +
                                '<div class="ur-pn-info-row">' +
                                    (icoPin ? '<img class="ur-pn-info-ico" src="' + icoPin + '" alt="">' : '') +
                                    '<span class="ur-pn-info-lbl">Tempat</span>' +
                                    '<span class="ur-pn-info-col">:</span>' +
                                    '<span class="ur-pn-info-val">' + esc(tempat) + '</span>' +
                                '</div>' +
                                '<div class="ur-pn-info-row">' +
                                    (icoCap ? '<img class="ur-pn-info-ico" src="' + icoCap + '" alt="">' : '') +
                                    '<span class="ur-pn-info-lbl">Tahun Pelajaran</span>' +
                                    '<span class="ur-pn-info-col">:</span>' +
                                    '<span class="ur-pn-info-val">' + esc(tahunPelajaran) + '</span>' +
                                '</div>' +
                            '</div>' +
                            '<div class="ur-pn-motto">&ldquo;' + esc(motto) + '&rdquo;</div>' +
                            '<div class="ur-pn-divider">' +
                                '<span class="ur-pn-divider-line"></span>' +
                                '<span class="ur-pn-divider-gem"></span>' +
                                '<span class="ur-pn-divider-line"></span>' +
                            '</div>' +
                            '<div class="ur-pn-qr-card">' +
                                (qrPng
                                    ? '<div class="ur-pn-qr-frame">' +
                                        '<img class="ur-pn-qr-img" src="' + qrPng + '" alt="QR ' + esc(kodePanitia) + '">' +
                                        '<span class="ur-pn-qr-logo-badge">' +
                                            buildSafeImgTag(logos.kanan, 'ur-pn-qr-logo', logos.defaultKanan) +
                                        '</span>' +
                                      '</div>'
                                    : '') +
                                '<div class="ur-pn-qr-meta">' +
                                    '<div class="ur-pn-qr-tag">Verifikasi Panitia</div>' +
                                    '<div class="ur-pn-qr-id">' + esc(kodePanitia) + '</div>' +
                                    '<div class="ur-pn-qr-school">' + esc(namaSekolah) + '</div>' +
                                    '<div class="ur-pn-qr-note">Pindai QR untuk membuka halaman verifikasi resmi panitia ujian.</div>' +
                                '</div>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }).join('');

            pages.push(
                '<div class="ur-page ur-page-portrait ur-panitia-page">' +
                    pairsHtml +
                '</div>'
            );
        }

        return pages;
    }

    function openKartuPanitiaPreview(opts) {
        var pages = buildKartuPanitiaPages(opts);
        var slug = String((opts && opts.judulUjian) || 'Ujian').replace(/[^a-zA-Z0-9]+/g, '_');
        var count = (opts && Array.isArray(opts.members)) ? opts.members.length : 0;
        openPreviewWithRaportEngine(
            pages,
            'portrait',
            'Kartu Panitia ' + ((opts && opts.judulUjian) || ''),
            'Kartu_Panitia_' + slug + '.pdf',
            'Kartu Panitia Ujian A4 Portrait (Depan & Belakang + QR) | ' + count + ' panitia (' + pages.length + ' halaman)',
            'Pratinjau Kartu Panitia Ujian (A4 Portrait)'
        );
    }

    window.BU_UJIAN_RUANG_PDF = {
        buildRoomPlan: buildRoomPlan,
        generateCode128DataUrl: generateCode128DataUrl,
        buildPanitiaVerifyUrl: buildPanitiaVerifyUrl,
        parsePanitiaVerifyToken: parsePanitiaVerifyToken,
        buildDenahPages: buildDenahPages,
        buildKartuMejaPages: buildKartuMejaPages,
        buildKartuPesertaPages: buildKartuPesertaPages,
        buildKartuPanitiaPages: buildKartuPanitiaPages,
        openDenahPreview: openDenahPreview,
        openKartuMejaPreview: openKartuMejaPreview,
        openKartuPesertaPreview: openKartuPesertaPreview,
        openKartuPanitiaPreview: openKartuPanitiaPreview
    };
})();
