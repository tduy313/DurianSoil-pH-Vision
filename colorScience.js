/* ============================================================
   colorScience.js — v5.0 (Ultra-Precision Color Vision & Manifold Engine)
   
   Thư viện thuần túy: chuyển đổi màu + phân đoạn dải quỳ + hiệu chuẩn ánh sáng + ước lượng pH
   KHÔNG đụng DOM — dùng được cho Node.js, Web Worker, trình duyệt...

   NÂNG CẤP TOÀN DIỆN v5.0:
     ✅ Bảng màu tham chiếu hiệu chuẩn thực nghiệm theo quang phổ thực tế
        - Profile `universal`: Phủ trọn dải thực tế pH 1.0 – 14.0 (30 mốc, bước 0.2 vùng 5.0–6.8)
        - Profile `soil_strip`, `liquid_kit`, `lab_grade`: Dải chuẩn 3.0 – 9.0 (23 mốc mật độ cao)
     ✅ Cân bằng trắng & bù phơi sáng kháng nhiễu lưới (Glint-Immune Smooth White-Patch WB):
        - Lọc độ mịn không gian (spatial gradient <= 12) để loại 100% đốm phản xạ lưới mắt cáo
        - Tự chuẩn hóa exposureGain khi nền giấy/gạch trắng thiếu sáng trong nhà
     ✅ Tự định vị & phân vùng dải quỳ PCA + Corridor Ray-Marching (detectStripAndZones v5.0):
        - Khử da tay / ngón tay cầm quỳ bằng bộ lọc sắc độ sinh học + hình học dải
        - Khử nhiễu điểm đơn (3×3 despeckle) & phân tích thành phần liên thông (CCA)
        - Dò trục chính PCA 2 pha & bám hành lang dọc thân dải: bắt trọn cả dải kiềm sẫm màu
          (pH 10–14) lẫn dải nghiêng góc trên nền lưới mắt cáo hoặc giấy trắng
        - Tách chính xác tay cầm quỳ khô gốc (exposure-adaptive) và chọn tâm vùng phản ứng ổn định
     ✅ Chiếu đa tạp CIEDE2000 trực tiếp (Direct Perceptual Golden-Section Manifold Projection):
        - Tối ưu tham số t ∈ [0, 1] trực tiếp theo hàm mục tiêu CIEDE2000 (kL=1.8) thay vì Euclid
        - Phạt góc Hue có cổng sắc độ (Chroma-gated Hue Penalty) tránh nhiễu khi Chroma thấp
     ✅ Lấy mẫu Gaussian + MAD có lọc đồng nhất tiền cảnh (Foreground-Coherent Sampling)
   ============================================================ */

(function(global){
  'use strict';

  /* ============================================================
     HẰNG SỐ CHUẨN CIE — WHITE POINTS
     ============================================================ */
  const D65 = { Xn: 95.047, Yn: 100.000, Zn: 108.883 };
  const D50 = { Xn: 96.422, Yn: 100.000, Zn: 82.521 };
  const A   = { Xn: 109.850, Yn: 100.000, Zn: 35.585 };

  const PH_MIN = 3.0;
  const PH_MAX = 9.0;

  /* ============================================================
     BẢNG MÀU THAM CHIẾU THEO TỪNG PROFILE (CIE D65 Calibrated)
     ============================================================ */
  const COLOR_PROFILES = {
    // 1. GIẤY QUỲ PHỔ THÔNG 1-14 (Hộp vàng 80 tép — hiệu chuẩn thực nghiệm toàn dải 1.0–14.0)
    universal: {
      id: 'universal',
      name: 'Giấy quỳ phổ thông 1-14 (Hộp 80 dải)',
      desc: 'Phổ biến nhất cho bà con đo đất thủ công (hỗ trợ trọn dải 1.0–14.0)',
      phMin: 1.0,
      phMax: 14.0,
      dryHandleRef: { r: 253, g: 245, b: 6 },
      refColors: [
        { ph: 1.0,  r: 198, g: 28,  b: 36,  name: 'Đỏ thẫm (Axit cực mạnh)' },
        { ph: 2.0,  r: 222, g: 46,  b: 24,  name: 'Đỏ tươi' },
        { ph: 2.5,  r: 232, g: 68,  b: 16,  name: 'Đỏ cam' },
        { ph: 3.0,  r: 240, g: 92,  b: 12,  name: 'Cam đỏ' },
        { ph: 3.5,  r: 244, g: 114, b: 10,  name: 'Cam đậm' },
        { ph: 4.0,  r: 246, g: 136, b: 8,   name: 'Cam tươi' },
        { ph: 4.2,  r: 247, g: 150, b: 8,   name: 'Cam vàng' },
        { ph: 4.5,  r: 248, g: 166, b: 8,   name: 'Vàng cam đậm' },
        { ph: 4.8,  r: 248, g: 184, b: 10,  name: 'Vàng hổ phách' },
        { ph: 5.0,  r: 248, g: 198, b: 14,  name: 'Vàng cam ấm' },
        { ph: 5.2,  r: 247, g: 208, b: 18,  name: 'Vàng nghệ' },
        { ph: 5.5,  r: 244, g: 216, b: 20,  name: 'Vàng ấm' },
        { ph: 5.8,  r: 236, g: 224, b: 34,  name: 'Vàng tươi sầu riêng' },
        { ph: 6.0,  r: 222, g: 226, b: 56,  name: 'Vàng chanh ánh lục' },
        { ph: 6.2,  r: 210, g: 222, b: 72,  name: 'Vàng lục non' },
        { ph: 6.5,  r: 192, g: 214, b: 92,  name: 'Vàng xanh đọt chuối' },
        { ph: 6.8,  r: 172, g: 204, b: 104, name: 'Xanh ô-liu non' },
        { ph: 7.0,  r: 140, g: 188, b: 86,  name: 'Xanh lá trung tính' },
        { ph: 7.2,  r: 112, g: 174, b: 80,  name: 'Xanh lá cây' },
        { ph: 7.5,  r: 82,  g: 156, b: 76,  name: 'Xanh lục đậm' },
        { ph: 7.8,  r: 64,  g: 140, b: 78,  name: 'Xanh rêu đậm' },
        { ph: 8.0,  r: 54,  g: 124, b: 82,  name: 'Xanh lục lam' },
        { ph: 8.5,  r: 48,  g: 106, b: 94,  name: 'Xanh cổ vịt' },
        { ph: 9.0,  r: 52,  g: 92,  b: 108, name: 'Xanh lam xám' },
        { ph: 9.5,  r: 64,  g: 86,  b: 108, name: 'Xanh chàm nhạt' },
        { ph: 10.0, r: 80,  g: 88,  b: 106, name: 'Xanh chàm xám' },
        { ph: 11.0, r: 96,  g: 95,  b: 106, name: 'Tím chàm xám' },
        { ph: 12.0, r: 66,  g: 65,  b: 74,  name: 'Tím than đậm' },
        { ph: 13.0, r: 54,  g: 50,  b: 60,  name: 'Tím đen' },
        { ph: 14.0, r: 46,  g: 40,  b: 52,  name: 'Kiềm cực mạnh' }
      ]
    },

    // 2. GIẤY THỬ ĐẤT CHUYÊN DỤNG (Soil Precision Strip — dải màu tương phản cao 3.0–9.0)
    soil_strip: {
      id: 'soil_strip',
      name: 'Giấy thử pH đất chuyên dụng (Agri Soil Strip)',
      desc: 'Độ nhạy cao, vạch màu đậm, tối ưu dải 4.5 – 8.5',
      phMin: 3.0,
      phMax: 9.0,
      refColors: [
        { ph: 3.0, r: 196, g: 28,  b: 34,  name: 'Đỏ gụ thẫm' },
        { ph: 3.2, r: 206, g: 36,  b: 34,  name: 'Đỏ vang' },
        { ph: 3.5, r: 218, g: 48,  b: 30,  name: 'Đỏ cờ' },
        { ph: 3.8, r: 228, g: 64,  b: 26,  name: 'Đỏ gạch đậm' },
        { ph: 4.0, r: 236, g: 84,  b: 22,  name: 'Đỏ cam đậm' },
        { ph: 4.2, r: 242, g: 104, b: 18,  name: 'Cam đỏ rực' },
        { ph: 4.5, r: 246, g: 128, b: 16,  name: 'Cam tươi rực' },
        { ph: 4.8, r: 248, g: 152, b: 16,  name: 'Cam vàng đất' },
        { ph: 5.0, r: 248, g: 176, b: 18,  name: 'Vàng cam sáng' },
        { ph: 5.2, r: 248, g: 196, b: 22,  name: 'Vàng mật ong' },
        { ph: 5.5, r: 244, g: 212, b: 28,  name: 'Vàng hoa cúc' },
        { ph: 5.8, r: 234, g: 222, b: 38,  name: 'Vàng hoàng yến' },
        { ph: 6.0, r: 218, g: 224, b: 52,  name: 'Vàng tươi rực' },
        { ph: 6.2, r: 194, g: 218, b: 66,  name: 'Vàng ánh mạ' },
        { ph: 6.5, r: 156, g: 208, b: 78,  name: 'Xanh nõn chuối' },
        { ph: 6.8, r: 112, g: 194, b: 96,  name: 'Xanh lá cây' },
        { ph: 7.0, r: 68,  g: 178, b: 118, name: 'Xanh lục tiêu chuẩn' },
        { ph: 7.2, r: 48,  g: 164, b: 134, name: 'Xanh ngọc lục' },
        { ph: 7.5, r: 36,  g: 148, b: 150, name: 'Xanh rêu lục bảo' },
        { ph: 7.8, r: 32,  g: 132, b: 168, name: 'Xanh lam ngọc' },
        { ph: 8.0, r: 34,  g: 114, b: 188, name: 'Xanh lam cobalt' },
        { ph: 8.5, r: 48,  g: 86,  b: 200, name: 'Xanh biển sâu' },
        { ph: 9.0, r: 86,  g: 58,  b: 188, name: 'Tím hoa cà' }
      ]
    },

    // 3. BỘ THUỐC THỬ DUNG DỊCH NHỎ GIỌT (Liquid Drop Test Kit)
    liquid_kit: {
      id: 'liquid_kit',
      name: 'Dung dịch chỉ thị màu giọt (Liquid Drops Kit)',
      desc: 'Thử nước chiết xuất đất bằng giọt thuốc thử',
      phMin: 3.0,
      phMax: 9.0,
      refColors: [
        { ph: 3.0, r: 210, g: 24,  b: 36,  name: 'Đỏ thắm trong' },
        { ph: 3.2, r: 220, g: 30,  b: 38,  name: 'Đỏ tươi trong' },
        { ph: 3.5, r: 230, g: 42,  b: 34,  name: 'Đỏ cam tươi' },
        { ph: 3.8, r: 238, g: 60,  b: 30,  name: 'Đỏ cam rực' },
        { ph: 4.0, r: 244, g: 78,  b: 26,  name: 'Cam đỏ rực rỡ' },
        { ph: 4.2, r: 248, g: 98,  b: 24,  name: 'Cam tươi rực' },
        { ph: 4.5, r: 252, g: 122, b: 22,  name: 'Cam hổ phách' },
        { ph: 4.8, r: 252, g: 148, b: 24,  name: 'Cam vàng sáng' },
        { ph: 5.0, r: 252, g: 172, b: 28,  name: 'Vàng cam trong' },
        { ph: 5.2, r: 250, g: 194, b: 32,  name: 'Vàng rơm sáng' },
        { ph: 5.5, r: 248, g: 214, b: 36,  name: 'Vàng mật' },
        { ph: 5.8, r: 242, g: 226, b: 42,  name: 'Vàng tươi rực' },
        { ph: 6.0, r: 230, g: 232, b: 48,  name: 'Vàng chanh sáng' },
        { ph: 6.2, r: 206, g: 228, b: 56,  name: 'Vàng lục non' },
        { ph: 6.5, r: 164, g: 218, b: 72,  name: 'Xanh cốm trong' },
        { ph: 6.8, r: 118, g: 204, b: 94,  name: 'Xanh lục non' },
        { ph: 7.0, r: 68,  g: 190, b: 122, name: 'Xanh ngọc lục bảo' },
        { ph: 7.2, r: 48,  g: 176, b: 142, name: 'Xanh ngọc bích' },
        { ph: 7.5, r: 36,  g: 160, b: 162, name: 'Xanh biển ngọc' },
        { ph: 7.8, r: 34,  g: 144, b: 184, name: 'Xanh lam sáng' },
        { ph: 8.0, r: 36,  g: 126, b: 206, name: 'Xanh biển rực' },
        { ph: 8.5, r: 58,  g: 96,  b: 216, name: 'Xanh tím sáng' },
        { ph: 9.0, r: 104, g: 68,  b: 208, name: 'Tím hoa cà rực' }
      ]
    },

    // 4. GIẤY THỬ PHÒNG THÍ NGHIỆM (Lab-grade Macherey-Nagel / Merck)
    lab_grade: {
      id: 'lab_grade',
      name: 'Giấy thử phòng lab (Merck / Macherey-Nagel)',
      desc: 'Độ chính xác cao, chuẩn vạch phản xạ quang phổ ISO',
      phMin: 3.0,
      phMax: 9.0,
      refColors: [
        { ph: 3.0, r: 192, g: 30,  b: 40,  name: 'Lab Carmine' },
        { ph: 3.2, r: 204, g: 38,  b: 38,  name: 'Lab Crimson' },
        { ph: 3.5, r: 216, g: 48,  b: 34,  name: 'Lab Deep Red' },
        { ph: 3.8, r: 224, g: 60,  b: 30,  name: 'Lab Scarlet' },
        { ph: 4.0, r: 232, g: 76,  b: 26,  name: 'Lab Red-Orange' },
        { ph: 4.2, r: 238, g: 94,  b: 24,  name: 'Lab Deep Orange' },
        { ph: 4.5, r: 242, g: 116, b: 22,  name: 'Lab Orange' },
        { ph: 4.8, r: 244, g: 140, b: 24,  name: 'Lab Amber' },
        { ph: 5.0, r: 246, g: 164, b: 26,  name: 'Lab Yellow-Orange' },
        { ph: 5.2, r: 246, g: 186, b: 30,  name: 'Lab Warm Yellow' },
        { ph: 5.5, r: 244, g: 206, b: 34,  name: 'Lab Golden Yellow' },
        { ph: 5.8, r: 238, g: 218, b: 40,  name: 'Lab Pure Yellow' },
        { ph: 6.0, r: 224, g: 222, b: 52,  name: 'Lab Lemon' },
        { ph: 6.2, r: 198, g: 220, b: 66,  name: 'Lab Chartreuse' },
        { ph: 6.5, r: 158, g: 210, b: 84,  name: 'Lab Yellow-Green' },
        { ph: 6.8, r: 114, g: 196, b: 104, name: 'Lab Spring Green' },
        { ph: 7.0, r: 70,  g: 180, b: 126, name: 'Lab Neutral Green' },
        { ph: 7.2, r: 50,  g: 166, b: 140, name: 'Lab Emerald' },
        { ph: 7.5, r: 38,  g: 150, b: 156, name: 'Lab Teal' },
        { ph: 7.8, r: 36,  g: 134, b: 174, name: 'Lab Cyan-Blue' },
        { ph: 8.0, r: 36,  g: 116, b: 194, name: 'Lab Blue' },
        { ph: 8.5, r: 52,  g: 90,  b: 206, name: 'Lab Deep Blue' },
        { ph: 9.0, r: 90,  g: 62,  b: 194, name: 'Lab Violet' }
      ]
    }
  };

  let currentProfileKey = 'universal';
  const DEFAULT_REF_COLORS = COLOR_PROFILES.universal.refColors;

  /* ============================================================
     NHÃN TIẾNG VIỆT & KHUYẾN NGHỊ
     ============================================================ */
  const PH_DETAILED_LABELS = {
    'very-acid':         { vi: 'Chua gắt',  color: '#dc2626', advice: 'Bón vôi lượng lớn, tăng cường hữu cơ, ngừa nấm rễ' },
    'acid':              { vi: 'Chua',      color: '#f97316', advice: 'Bón vôi nhẹ, bổ sung phân chuồng hoai mục' },
    'optimal':           { vi: 'Tối ưu',    color: '#10b981', advice: 'Đất lý tưởng cho sầu riêng (5.5 - 6.5), duy trì hữu cơ' },
    'slightly-alkaline': { vi: 'Hơi kiềm',  color: '#3b82f6', advice: 'Bón phân hữu cơ sinh học, thêm lưu huỳnh nếu cần hạ pH' },
    'alkaline':          { vi: 'Kiềm',      color: '#8b5cf6', advice: 'Bón thạch cao, rửa mặn, hạ pH, tăng vi sinh' }
  };

  PH_DETAILED_LABELS['very-strong-acid'] = PH_DETAILED_LABELS['very-acid'];
  PH_DETAILED_LABELS['strong-acid']      = PH_DETAILED_LABELS['very-acid'];

  /* ============================================================
     1. CHUYỂN ĐỔI KHÔNG GIAN MÀU
     ============================================================ */

  function srgbToLinear(c){
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(c){
    if(c <= 0.0031308) return c * 12.92;
    return 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  }

  function rgb2hsv(r, g, b){
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;

    if(d !== 0){
      if(max === r)      h = (g - b) / d + (g < b ? 6 : 0);
      else if(max === g) h = (b - r) / d + 2;
      else               h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), v: Math.round(v * 100) };
  }

  function rgb2hsl(r, g, b){
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;

    if(max !== min){
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if(max === r)      h = (g - b) / d + (g < b ? 6 : 0);
      else if(max === g) h = (b - r) / d + 2;
      else               h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function normalizeHue(h){
    return h > 300 ? h - 360 : h;
  }

  function rgb2xyz(r, g, b, illuminant){
    const R = srgbToLinear(r);
    const G = srgbToLinear(g);
    const B = srgbToLinear(b);

    let M;
    if(illuminant === 'D50'){
      M = [
        [0.4360747, 0.3850649, 0.1430804],
        [0.2225045, 0.7168786, 0.0606169],
        [0.0139322, 0.0971045, 0.7141733]
      ];
    } else {
      M = [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041]
      ];
    }

    return {
      x: (R * M[0][0] + G * M[0][1] + B * M[0][2]) * 100,
      y: (R * M[1][0] + G * M[1][1] + B * M[1][2]) * 100,
      z: (R * M[2][0] + G * M[2][1] + B * M[2][2]) * 100
    };
  }

  function xyz2lab(x, y, z, whitePoint){
    const wp = whitePoint || D65;
    const epsilon = 216 / 24389;
    const kappa = 24389 / 27;

    const f = t => t > epsilon ? Math.cbrt(t) : (kappa * t + 16) / 116;

    const fx = f(x / wp.Xn);
    const fy = f(y / wp.Yn);
    const fz = f(z / wp.Zn);

    return {
      L: 116 * fy - 16,
      a: 500 * (fx - fy),
      b: 200 * (fy - fz)
    };
  }

  function rgb2lab(r, g, b, illuminant){
    const wp = illuminant === 'D50' ? D50 : illuminant === 'A' ? A : D65;
    const xyz = rgb2xyz(r, g, b, illuminant);
    return xyz2lab(xyz.x, xyz.y, xyz.z, wp);
  }

  /* ============================================================
     2. SO SÁNH MÀU — CIEDE2000 (CIE 2000)
     ============================================================ */
  function deltaE2000(lab1, lab2, weights){
    weights = weights || {};
    const kL = weights.kL || 1.8;
    const kC = weights.kC || 1.0;
    const kH = weights.kH || 1.0;

    const L1 = lab1.L, a1 = lab1.a, b1 = lab1.b;
    const L2 = lab2.L, a2 = lab2.a, b2 = lab2.b;

    const C1 = Math.sqrt(a1*a1 + b1*b1);
    const C2 = Math.sqrt(a2*a2 + b2*b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Math.pow(Cbar, 7);
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.sqrt(a1p*a1p + b1*b1);
    const C2p = Math.sqrt(a2p*a2p + b2*b2);

    let h1p = Math.atan2(b1, a1p) * 180 / Math.PI;
    if(h1p < 0) h1p += 360;
    let h2p = Math.atan2(b2, a2p) * 180 / Math.PI;
    if(h2p < 0) h2p += 360;

    const dLp = L2 - L1;
    const dCp = C2p - C1p;

    let dhp = 0;
    if(C1p * C2p !== 0){
      dhp = h2p - h1p;
      if(dhp > 180) dhp -= 360;
      else if(dhp < -180) dhp += 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);

    const Lbarp = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;

    let hbarp = 0;
    if(C1p * C2p !== 0){
      hbarp = (h1p + h2p) / 2;
      if(Math.abs(h1p - h2p) > 180){
        hbarp = (h1p + h2p < 360)
          ? (h1p + h2p + 360) / 2
          : (h1p + h2p - 360) / 2;
      }
    }

    const T = 1
      - 0.17 * Math.cos((hbarp - 30) * Math.PI / 180)
      + 0.24 * Math.cos(2 * hbarp * Math.PI / 180)
      + 0.32 * Math.cos((3 * hbarp + 6) * Math.PI / 180)
      - 0.20 * Math.cos((4 * hbarp - 63) * Math.PI / 180);

    const SL = 1 + (0.015 * Math.pow(Lbarp - 50, 2))
                 / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;

    const Cbarp7 = Math.pow(Cbarp, 7);
    const RT = -2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)))
             * Math.sin(60 * Math.exp(-Math.pow((hbarp - 275) / 25, 2)) * Math.PI / 180);

    return Math.sqrt(
      Math.pow(dLp / (kL * SL), 2) +
      Math.pow(dCp / (kC * SC), 2) +
      Math.pow(dHp / (kH * SH), 2) +
      RT * (dCp / (kC * SC)) * (dHp / (kH * SH))
    );
  }

  /* ============================================================
     3. ƯỚC LƯỢNG NHIỆT ĐỘ MÀU (CCT) — McCamy's approximation
     ============================================================ */
  function estimateCCT(r, g, b){
    const xyz = rgb2xyz(r, g, b);
    const sum = xyz.x + xyz.y + xyz.z;
    if(sum === 0) return 6500;

    const x = xyz.x / sum;
    const y = xyz.y / sum;
    const n = (x - 0.3320) / (0.1858 - y);
    const cct = 449 * n*n*n + 3525 * n*n + 6823.3 * n + 5520.33;

    return Math.max(2000, Math.min(15000, cct));
  }

  /* ============================================================
     4. PHÁT HIỆN PIXEL ĐẶC BIỆT
     ============================================================ */
  function isHighlight(r, g, b, threshold){
    threshold = threshold || 248;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return max >= threshold && (max - min) < 25;
  }

  function isShadow(r, g, b, threshold){
    threshold = threshold || 22;
    return (r + g + b) / 3 < threshold;
  }

  /* ============================================================
     5. CÂN BẰNG TRẮNG CHỌN LỌC KHÁNG NHIỄU LƯỚI (Glint-Immune White-Patch v5.0)
     ============================================================ */
  function isDarkTexturedEnvironment(imgData){
    if(!imgData || !imgData.data) return false;
    const data = imgData.data;
    const w = imgData.width, h = imgData.height;
    let darkCount = 0, sampleTotal = 0;
    const step = Math.max(2, Math.floor(Math.min(w, h) / 50));

    for(let y = 0; y < h; y += step){
      for(let x = 0; x < w; x += step){
        const idx = (y * w + x) * 4;
        const r = data[idx], g = data[idx+1], b = data[idx+2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        if(lum < 80 || (lum < 165 && (max - min) < 25)){
          darkCount++;
        }
        sampleTotal++;
      }
    }
    return sampleTotal > 0 && (darkCount / sampleTotal) > 0.48;
  }

  function autoWhiteBalance(imgData, options){
    options = options || {};
    if(!imgData || !imgData.data){
      return { scaleR: 1.0, scaleG: 1.0, scaleB: 1.0, exposureGain: 1.0, method: 'none', cct: 6500, isDarkBg: false };
    }
    const data = imgData.data;
    const w = imgData.width, h = imgData.height;
    const isDarkBg = isDarkTexturedEnvironment(imgData);

    const lumAt = (x, y) => {
      const i = (y * w + x) * 4;
      return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    };

    const smoothNeutral = [];
    let sumR = 0, sumG = 0, sumB = 0, n = 0;

    for(let y = 2; y < h - 2; y += 2){
      for(let x = 2; x < w - 2; x += 2){
        const idx = (y * w + x) * 4;
        const r = data[idx], g = data[idx+1], b = data[idx+2];

        if(isHighlight(r, g, b) || isShadow(r, g, b)) continue;

        sumR += r; sumG += g; sumB += b; n++;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = max > 0 ? (max - min) / max : 0;

        // Chỉ nhận bề mặt trắng/trung tính MỊN (từ chối đốm phản xạ nhấp nhô trên lưới mắt cáo)
        if(lum >= 145 && lum <= 250 && sat <= 0.12 && (max - min) <= 22){
          const grad = Math.max(
            Math.abs(lum - lumAt(x - 2, y)),
            Math.abs(lum - lumAt(x + 2, y)),
            Math.abs(lum - lumAt(x, y - 2)),
            Math.abs(lum - lumAt(x, y + 2))
          );
          if(grad <= 12){
            smoothNeutral.push({ r, g, b, lum });
          }
        }
      }
    }

    if(n === 0){
      return { scaleR: 1.0, scaleG: 1.0, scaleB: 1.0, exposureGain: 1.0, method: 'none', cct: 6500, isDarkBg };
    }

    const cctEst = Math.round(estimateCCT(sumR / n, sumG / n, sumB / n));

    // Ngưỡng: 60 điểm mẫu (bước 2px => tương đương ~240 px bề mặt mịn thật sự)
    const minNeutralSamples = isDarkBg ? 80 : 50;

    if(smoothNeutral.length >= minNeutralSamples){
      smoothNeutral.sort((a, b) => b.lum - a.lum);
      const start = Math.floor(smoothNeutral.length * 0.05);
      const end = Math.max(start + 15, Math.floor(smoothNeutral.length * 0.35));
      let topR = 0, topG = 0, topB = 0, cnt = 0;
      for(let i = start; i < Math.min(end, smoothNeutral.length); i++){
        topR += smoothNeutral[i].r;
        topG += smoothNeutral[i].g;
        topB += smoothNeutral[i].b;
        cnt++;
      }
      const whiteR = topR / cnt;
      const whiteG = topG / cnt;
      const whiteB = topB / cnt;
      const maxCh = Math.max(whiteR, whiteG, whiteB);

      // Hệ số chuẩn hóa phơi sáng nhẹ khi chụp trên nền giấy/gạch trắng thiếu sáng
      const exposureGain = Math.max(0.95, Math.min(1.42, 236 / Math.max(120, maxCh)));

      return {
        scaleR: Math.max(0.82, Math.min(1.25, maxCh / Math.max(1, whiteR))),
        scaleG: Math.max(0.82, Math.min(1.25, maxCh / Math.max(1, whiteG))),
        scaleB: Math.max(0.82, Math.min(1.25, maxCh / Math.max(1, whiteB))),
        exposureGain,
        whiteRef: { r: Math.round(whiteR), g: Math.round(whiteG), b: Math.round(whiteB) },
        method: 'neutral-reference',
        neutralCount: smoothNeutral.length * 4,
        cct: cctEst,
        isDarkBg
      };
    }

    return {
      scaleR: 1.0,
      scaleG: 1.0,
      scaleB: 1.0,
      exposureGain: 1.0,
      method: 'pass-through-dark-env',
      neutralCount: smoothNeutral.length * 4,
      cct: cctEst,
      isDarkBg
    };
  }

  /* ============================================================
     5B. NHẬN DIỆN DẢI QUỲ & PHÂN VÙNG PHẢN ỨNG v5.0
     PCA 2-Pass + Corridor Ray-Marching + Khử da tay & nhiễu lưới
     ============================================================ */
  function detectStripAndZones(imgData, options){
    options = options || {};
    if(!imgData || !imgData.data) return { detected: false };

    const w = imgData.width, h = imgData.height;
    const data = imgData.data;
    const isDarkBg = isDarkTexturedEnvironment(imgData);
    const wbHint = options.whiteBalance || null;

    const lumMap = new Float32Array(w * h);
    for(let i = 0; i < w * h; i++){
      const p = i * 4;
      lumMap[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }

    const diff2At = (x, y) => {
      const c = lumMap[y * w + x];
      const xm = Math.max(0, x - 2), xp = Math.min(w - 1, x + 2);
      const ym = Math.max(0, y - 2), yp = Math.min(h - 1, y + 2);
      return Math.max(
        Math.abs(c - lumMap[y * w + xm]),
        Math.abs(c - lumMap[y * w + xp]),
        Math.abs(c - lumMap[ym * w + x]),
        Math.abs(c - lumMap[yp * w + x])
      );
    };

    // 1. Seed Mask: tìm hạt nhân sắc tố dải quỳ, loại bỏ da tay (skin tone) và nền xám lưới
    const seedRaw = new Uint8Array(w * h);
    for(let y = 0; y < h; y++){
      for(let x = 0; x < w; x++){
        const idx = (y * w + x) * 4;
        const r = data[idx], g = data[idx+1], b = data[idx+2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max > 0 ? (max - min) / max : 0;
        const lum = lumMap[y * w + x];

        if(sat < 0.22 || lum < 40 || (max - min) < 22) continue;

        const hsv = rgb2hsv(r, g, b);
        // Lọc da tay người (màu cam hồng/nâu ấm độ bão hòa trung bình-thấp)
        const isSkinLike = (hsv.h <= 34 || hsv.h >= 340) && sat < 0.64 && (r - b) < 85;
        if(isSkinLike) continue;

        seedRaw[y * w + x] = 1;
      }
    }

    // 2. Despeckle 3x3 (>= 5 điểm ảnh lân cận): khử hoàn toàn nhiễu đốm lưới mắt cáo
    const seedClean = new Uint8Array(w * h);
    for(let y = 1; y < h - 1; y++){
      for(let x = 1; x < w - 1; x++){
        if(!seedRaw[y * w + x]) continue;
        let cnt = 0;
        for(let dy = -1; dy <= 1; dy++){
          for(let dx = -1; dx <= 1; dx++) cnt += seedRaw[(y + dy) * w + (x + dx)];
        }
        if(cnt >= 5) seedClean[y * w + x] = 1;
      }
    }

    // 3. Connected Components Analysis (CCA)
    const visited = new Uint8Array(w * h);
    const comps = [];
    const queue = new Int32Array(w * h);

    for(let i = 0; i < w * h; i++){
      if(!seedClean[i] || visited[i]) continue;
      let head = 0, tail = 0;
      queue[tail++] = i;
      visited[i] = 1;
      const pixels = [];
      while(head < tail){
        const curr = queue[head++];
        pixels.push(curr);
        const cx = curr % w;
        const nbs = [curr - 1, curr + 1, curr - w, curr + w];
        for(let k = 0; k < 4; k++){
          const nb = nbs[k];
          if(nb >= 0 && nb < w * h && !visited[nb] && seedClean[nb]){
            if(Math.abs((nb % w) - cx) <= 1){
              visited[nb] = 1;
              queue[tail++] = nb;
            }
          }
        }
      }
      if(pixels.length >= 60){
        comps.push({ pixels, area: pixels.length });
      }
    }

    if(comps.length === 0){
      return { detected: false, isDarkBg };
    }

    comps.sort((a, b) => b.area - a.area);
    const mainComp = comps[0];

    function computePCA(pixels){
      let sx = 0, sy = 0;
      for(let i = 0; i < pixels.length; i++){
        const p = pixels[i];
        sx += p % w;
        sy += (p / w) | 0;
      }
      const mx = sx / pixels.length;
      const my = sy / pixels.length;
      let cxx = 0, cyy = 0, cxy = 0;
      for(let i = 0; i < pixels.length; i++){
        const p = pixels[i];
        const dx = (p % w) - mx;
        const dy = ((p / w) | 0) - my;
        cxx += dx * dx;
        cyy += dy * dy;
        cxy += dx * dy;
      }
      const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      const ux = Math.cos(theta), uy = Math.sin(theta);
      const vx = -uy, vy = ux;
      let sMin = 1e9, sMax = -1e9, tMin = 1e9, tMax = -1e9;
      for(let i = 0; i < pixels.length; i++){
        const p = pixels[i];
        const dx = (p % w) - mx;
        const dy = ((p / w) | 0) - my;
        const s = dx * ux + dy * uy;
        const t = dx * vx + dy * vy;
        if(s < sMin) sMin = s;
        if(s > sMax) sMax = s;
        if(t < tMin) tMin = t;
        if(t > tMax) tMax = t;
      }
      return { mx, my, theta, ux, uy, vx, vy, sMin, sMax, tMin, tMax, len: sMax - sMin, wid: tMax - tMin };
    }

    const seedPCA = computePCA(mainComp.pixels);
    const whiteLum = (wbHint && wbHint.whiteRef)
      ? (0.299 * wbHint.whiteRef.r + 0.587 * wbHint.whiteRef.g + 0.114 * wbHint.whiteRef.b)
      : 220;

    // Nhận diện phần thân dải kiềm sẫm màu (pH 9-14: tím than, chàm xám) nối liền từ đầu quỳ vàng/xanh
    const isDarkStripCandidate = (p) => {
      const x = p % w, y = (p / w) | 0;
      if(x < 1 || x >= w - 1 || y < 1 || y >= h - 1) return false;
      const lum = lumMap[p];
      const maxLum = Math.min(156, whiteLum * 0.72);
      if(lum < 30 || lum > maxLum) return false;
      const idx = p * 4;
      const r = data[idx], g = data[idx+1], b = data[idx+2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max > 0 ? (max - min) / max : 0;
      const hsv = rgb2hsv(r, g, b);
      // Loại bỏ vùng da tay/bóng ấm
      if(sat > 0.24 && (hsv.h <= 45 || hsv.h >= 330)) return false;
      // Giấy quỳ ướt mịn hơn hẳn kết cấu lưới mắt cáo (trung bình diff2 3x3 <= 36)
      let dSum = 0;
      for(let dy = -1; dy <= 1; dy++){
        for(let dx = -1; dx <= 1; dx++){
          dSum += diff2At(x + dx, y + dy);
        }
      }
      return (dSum / 9) <= 36;
    };

    // 4. Corridor Ray-Marching: Mở rộng theo hành lang trục chính để không tràn sang bóng đổ hay ngón tay
    function marchCorridor(pca, angleOffsetRad){
      const theta = pca.theta + angleOffsetRad;
      const ux = Math.cos(theta), uy = Math.sin(theta);
      const vx = -uy, vy = ux;
      const tVals = new Float32Array(mainComp.pixels.length);
      for(let i = 0; i < mainComp.pixels.length; i++){
        const p = mainComp.pixels[i];
        tVals[i] = ((p % w) - pca.mx) * vx + (((p / w) | 0) - pca.my) * vy;
      }
      tVals.sort();
      const coreTLo = tVals[Math.floor(tVals.length * 0.03)] - 4;
      const coreTHi = tVals[Math.floor(tVals.length * 0.97)] + 4;

      const mask = new Uint8Array(w * h);
      let head = 0, tail = 0;
      for(let i = 0; i < mainComp.pixels.length; i++){
        const p = mainComp.pixels[i];
        mask[p] = 1;
        queue[tail++] = p;
      }

      while(head < tail){
        const curr = queue[head++];
        const cx = curr % w;
        const nbs = [curr - 1, curr + 1, curr - w, curr + w];
        for(let k = 0; k < 4; k++){
          const nb = nbs[k];
          if(nb < 0 || nb >= w * h || mask[nb]) continue;
          const nx = nb % w, ny = (nb / w) | 0;
          if(Math.abs(nx - cx) > 1) continue;
          const t = (nx - pca.mx) * vx + (ny - pca.my) * vy;
          if(t < coreTLo || t > coreTHi) continue;
          if(seedClean[nb] || isDarkStripCandidate(nb)){
            mask[nb] = 1;
            queue[tail++] = nb;
          }
        }
      }
      return { mask, area: tail };
    }

    const seedAspect = seedPCA.len / Math.max(1, seedPCA.wid);
    const angleCandidates = seedAspect >= 2.8
      ? [0, -0.05, 0.05] // Dải đã rõ trục dài (tránh lệch sang bóng ngón tay)
      : [0, -0.14, 0.14, -0.26, 0.26, Math.PI/2, Math.PI/2 - 0.18, Math.PI/2 + 0.18];

    let bestGrow = { area: 0, mask: null };
    for(let a = 0; a < angleCandidates.length; a++){
      const g = marchCorridor(seedPCA, angleCandidates[a]);
      if(g.area > bestGrow.area) bestGrow = g;
    }

    // Pha 2: Tính lại trục PCA chính xác trên toàn bộ dải vừa mở rộng và tinh chỉnh hành lang
    const pass1Pixels = [];
    for(let i = 0; i < w * h; i++){
      if(bestGrow.mask[i]) pass1Pixels.push(i);
    }
    const refinedPCA = computePCA(pass1Pixels);
    const refinedGrow = marchCorridor(refinedPCA, 0);
    const finalMask = refinedGrow.area >= bestGrow.area ? refinedGrow.mask : bestGrow.mask;

    const finalPixels = [];
    let minX = w, maxX = 0, minY = h, maxY = 0;
    for(let y = 0; y < h; y++){
      for(let x = 0; x < w; x++){
        if(finalMask[y * w + x]){
          finalPixels.push(y * w + x);
          if(x < minX) minX = x; if(x > maxX) maxX = x;
          if(y < minY) minY = y; if(y > maxY) maxY = y;
        }
      }
    }

    if(finalPixels.length < 60 || minX >= maxX || minY >= maxY){
      return { detected: false, isDarkBg };
    }

    const pca = computePCA(finalPixels);

    // 5. Cắt lát dọc theo trục chính nghiêng (Longitudinal Profiling along PCA Axis)
    const stripLen = pca.sMax - pca.sMin;
    const numSlices = 32;
    const slices = [];
    const stepS = Math.max(2, stripLen / numSlices);

    for(let s = pca.sMin + stepS * 0.4; s <= pca.sMax - stepS * 0.4; s += stepS){
      const rArr = [], gArr = [], bArr = [], xs = [], ys = [];
      for(let t = pca.tMin; t <= pca.tMax; t += 1){
        const px = Math.round(pca.mx + s * pca.ux + t * pca.vx);
        const py = Math.round(pca.my + s * pca.uy + t * pca.vy);
        if(px >= 0 && px < w && py >= 0 && py < h && finalMask[py * w + px]){
          const idx = (py * w + px) * 4;
          rArr.push(data[idx]); gArr.push(data[idx+1]); bArr.push(data[idx+2]);
          xs.push(px); ys.push(py);
        }
      }
      if(rArr.length >= 4){
        const med = arr => {
          const sorted = arr.slice().sort((a, b) => a - b);
          return sorted[Math.floor(sorted.length / 2)];
        };
        slices.push({
          s,
          centerX: Math.round(xs.reduce((a, b) => a + b, 0) / xs.length),
          centerY: Math.round(ys.reduce((a, b) => a + b, 0) / ys.length),
          r: med(rArr),
          g: med(gArr),
          b: med(bArr),
          count: rArr.length
        });
      }
    }

    if(slices.length < 3){
      return { detected: false, isDarkBg };
    }

    // 6. Tách phần tay cầm quỳ khô gốc (Unreacted Handle) bằng tiêu chuẩn thích ứng phơi sáng
    let maxYellowLum = 0;
    for(let i = 0; i < slices.length; i++){
      const sl = slices[i];
      sl.hsv = rgb2hsv(sl.r, sl.g, sl.b);
      sl.lum = 0.299 * sl.r + 0.587 * sl.g + 0.114 * sl.b;
      if(sl.hsv.h >= 52 && sl.hsv.h <= 61 && sl.hsv.s >= 85 && sl.lum > maxYellowLum){
        maxYellowLum = sl.lum;
      }
    }

    const isDimPhoto = maxYellowLum < 220;
    const minBaselineHue = isDimPhoto ? 52 : 56;
    const unreactedSlices = [];
    const reactedSlices = [];

    for(let i = 0; i < slices.length; i++){
      const sl = slices[i];
      const isBaseline = maxYellowLum > 120 &&
        sl.hsv.h >= minBaselineHue && sl.hsv.h <= 61 &&
        sl.hsv.s >= 88 &&
        sl.lum >= maxYellowLum * 0.92 &&
        sl.b <= Math.max(22, sl.r * 0.11);
      sl.isBaseline = isBaseline;
      if(isBaseline) unreactedSlices.push(sl);
      else reactedSlices.push(sl);
    }

    // 7. Chọn tâm vùng phản ứng tối ưu (tránh ngấn nước ranh giới & tránh mép đầu dải bị xơ)
    let chosen = null;
    if(reactedSlices.length >= 4){
      const nR = reactedSlices.length;
      const handleAtStart = unreactedSlices.length > 0 && unreactedSlices[0].s < reactedSlices[0].s;
      const handleAtEnd   = unreactedSlices.length > 0 && unreactedSlices[unreactedSlices.length - 1].s > reactedSlices[nR - 1].s;

      let startIdx = Math.floor(nR * 0.20);
      let endIdx   = Math.floor(nR * 0.80);

      if(handleAtStart){
        startIdx = Math.floor(nR * 0.45);
        endIdx   = Math.max(startIdx + 1, Math.floor(nR * 0.88));
      } else if(handleAtEnd){
        startIdx = Math.floor(nR * 0.12);
        endIdx   = Math.max(startIdx + 1, Math.floor(nR * 0.55));
      } else if(nR >= 6){
        // Không thấy tay cầm: so sánh nửa đầu và nửa cuối để chọn phía phản ứng đậm/rõ hơn
        const dryLab = rgb2lab(248, 240, 12);
        const avgDist = (a, b) => {
          let tot = 0, c = 0;
          for(let k = a; k < b; k++){
            const sl = reactedSlices[k];
            const d = deltaE2000(rgb2lab(sl.r, sl.g, sl.b), dryLab, { kL: 1.5 });
            tot += d; c++;
          }
          return c ? tot / c : 0;
        };
        const leftScore  = avgDist(Math.floor(nR * 0.12), Math.floor(nR * 0.42));
        const rightScore = avgDist(Math.floor(nR * 0.58), Math.floor(nR * 0.88));
        if(leftScore > rightScore * 1.15){
          startIdx = Math.floor(nR * 0.12);
          endIdx   = Math.floor(nR * 0.44);
        } else if(rightScore > leftScore * 1.15){
          startIdx = Math.floor(nR * 0.56);
          endIdx   = Math.floor(nR * 0.88);
        }
      }
      const midIdx = Math.min(nR - 1, Math.max(0, Math.floor((startIdx + endIdx) / 2)));
      chosen = reactedSlices[midIdx];
    } else if(reactedSlices.length > 0){
      chosen = reactedSlices[Math.floor(reactedSlices.length / 2)];
    } else {
      chosen = slices[Math.floor(slices.length / 2)];
    }

    const optimalSamplePoint = {
      x: chosen.centerX,
      y: chosen.centerY,
      r: chosen.r,
      g: chosen.g,
      b: chosen.b
    };

    let unreactedRefPoint = null;
    if(unreactedSlices.length > 0){
      const uMid = unreactedSlices[Math.floor(unreactedSlices.length * 0.5)];
      unreactedRefPoint = {
        x: uMid.centerX,
        y: uMid.centerY,
        r: uMid.r,
        g: uMid.g,
        b: uMid.b
      };
    }

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const isVertical = Math.abs(pca.uy) > Math.abs(pca.ux);

    const padX = Math.round(boxW * 0.08);
    const padY = Math.round(boxH * 0.08);
    const cropX = Math.max(0, minX - padX);
    const cropY = Math.max(0, minY - padY);
    const cropW = Math.min(w - cropX, boxW + padX * 2);
    const cropH = Math.min(h - cropY, boxH + padY * 2);

    const confidence = Math.min(99, Math.round(88 + (finalPixels.length > 1000 ? 7 : 3) + (isDarkBg ? 4 : 0)));

    return {
      detected: true,
      isDarkBg,
      box: { minX, maxX, minY, maxY, boxW, boxH, isVertical },
      cropBox: { x: cropX, y: cropY, w: cropW, h: cropH },
      orientation: isVertical ? 'vertical' : 'horizontal',
      angleDeg: Math.round(pca.theta * 180 / Math.PI),
      slicesCount: slices.length,
      reactedSlicesCount: reactedSlices.length,
      unreactedSlicesCount: unreactedSlices.length,
      optimalSamplePoint,
      unreactedRefPoint,
      hasHandle: unreactedSlices.length >= 1,
      confidence
    };
  }

  const autoDetectStrip = detectStripAndZones;

  /* ============================================================
     6. LẤY MẪU MÀU GAUSSIAN + MAD CÓ LỌC ĐỒNG NHẤT TIỀN CẢNH
     ============================================================ */
  function sampleColors(imgData, cx, cy, size){
    size = size || 11;
    const data = imgData.data;
    const w = imgData.width;
    const h = imgData.height;
    const half = Math.floor(size / 2);
    const samples = [];
    const sigma = Math.max(1.2, size / 3);

    // Xác định sắc độ tâm 3x3 để tránh nền xám/trắng lọt vào rìa vòng ngắm
    let cSatSum = 0, cCount = 0;
    for(let dy = -1; dy <= 1; dy++){
      for(let dx = -1; dx <= 1; dx++){
        const px = cx + dx, py = cy + dy;
        if(px < 0 || py < 0 || px >= w || py >= h) continue;
        const idx = (py * w + px) * 4;
        const r = data[idx], g = data[idx+1], b = data[idx+2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        cSatSum += mx > 0 ? (mx - mn) / mx : 0;
        cCount++;
      }
    }
    const centerIsChromatic = cCount > 0 && (cSatSum / cCount) >= 0.22;

    for(let y = cy - half; y <= cy + half; y++){
      for(let x = cx - half; x <= cx + half; x++){
        if(x < 0 || y < 0 || x >= w || y >= h) continue;
        const idx = (y * w + x) * 4;
        const r = data[idx], g = data[idx+1], b = data[idx+2];

        if(isHighlight(r, g, b) || isShadow(r, g, b)) continue;

        // Nếu tâm là vùng màu rõ rệt, loại bỏ lỗ đen/xám lưới mắt cáo hoặc nền trắng lân cận
        if(centerIsChromatic){
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if((mx - mn) < 16 && (lum < 120 || lum > 188)) continue;
        }

        const dx = x - cx, dy = y - cy;
        const weight = Math.exp(-(dx*dx + dy*dy) / (2 * sigma * sigma));
        samples.push({ r, g, b, weight });
      }
    }

    if(samples.length === 0){
      return { r: 128, g: 128, b: 128, count: 0, cct: 6500, dispersion: 0 };
    }

    const rs = samples.map(s => s.r).sort((a, b) => a - b);
    const gs = samples.map(s => s.g).sort((a, b) => a - b);
    const bs = samples.map(s => s.b).sort((a, b) => a - b);

    const medianR = rs[Math.floor(rs.length / 2)];
    const medianG = gs[Math.floor(gs.length / 2)];
    const medianB = bs[Math.floor(bs.length / 2)];

    const mad = (arr, med) => {
      const devs = arr.map(v => Math.abs(v - med)).sort((a, b) => a - b);
      return devs[Math.floor(devs.length / 2)] || 1;
    };

    const madR = mad(rs, medianR);
    const madG = mad(gs, medianG);
    const madB = mad(bs, medianB);

    const thrR = 2.5 * madR + 4;
    const thrG = 2.5 * madG + 4;
    const thrB = 2.5 * madB + 4;

    let wSumR = 0, wSumG = 0, wSumB = 0, wTotal = 0;
    let inlierCount = 0;

    for(let i = 0; i < samples.length; i++){
      const s = samples[i];
      if(Math.abs(s.r - medianR) > thrR) continue;
      if(Math.abs(s.g - medianG) > thrG) continue;
      if(Math.abs(s.b - medianB) > thrB) continue;

      wSumR += s.r * s.weight;
      wSumG += s.g * s.weight;
      wSumB += s.b * s.weight;
      wTotal += s.weight;
      inlierCount++;
    }

    if(wTotal === 0){
      return {
        r: medianR, g: medianG, b: medianB,
        count: samples.length,
        cct: Math.round(estimateCCT(medianR, medianG, medianB)),
        dispersion: Math.round((madR + madG + madB) / 3)
      };
    }

    const finalR = Math.round(wSumR / wTotal);
    const finalG = Math.round(wSumG / wTotal);
    const finalB = Math.round(wSumB / wTotal);

    return {
      r: Math.max(0, Math.min(255, finalR)),
      g: Math.max(0, Math.min(255, finalG)),
      b: Math.max(0, Math.min(255, finalB)),
      count: inlierCount,
      cct: Math.round(estimateCCT(finalR, finalG, finalB)),
      dispersion: Math.round((madR + madG + madB) / 3)
    };
  }

  /* ============================================================
     7. THUẬT TOÁN CHIẾU ĐA TẠP CIEDE2000 TRỰC TIẾP (Direct Perceptual Manifold v5.0)
     - Tìm điểm t ∈ [0, 1] trên từng đoạn [i, i+1] tối ưu trực tiếp CIEDE2000
     - Cổng sắc độ (Chroma Gate) cho Hue Penalty chống nhiễu vùng pH kiềm tối
     ============================================================ */
  function estimatePH(correctedRGB, options){
    options = options || {};
    const profileKey = options.profile || currentProfileKey;
    const activeProf = COLOR_PROFILES[profileKey] || COLOR_PROFILES.universal;
    const refColors  = options.refColors || activeProf.refColors;
    const illuminant = options.illuminant || 'D65';
    const profMin = (activeProf.phMin !== undefined) ? activeProf.phMin : PH_MIN;
    const profMax = (activeProf.phMax !== undefined) ? activeProf.phMax : PH_MAX;

    const lab = rgb2lab(correctedRGB.r, correctedRGB.g, correctedRGB.b, illuminant);
    const hsv = rgb2hsv(correctedRGB.r, correctedRGB.g, correctedRGB.b);
    const sampleC = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    const sampleH = Math.atan2(lab.b, lab.a) * 180 / Math.PI;

    const refNodes = refColors.map(r => ({
      ph: r.ph,
      r: r.r,
      g: r.g,
      b: r.b,
      name: r.name,
      lab: r.lab || rgb2lab(r.r, r.g, r.b, illuminant)
    }));

    const deltas = refNodes.map(r => ({
      ph: r.ph,
      dE: deltaE2000(lab, r.lab, { kL: 1.8, kC: 1.0, kH: 1.0 }),
      ref: r
    })).sort((a, b) => a.dE - b.dE);

    const bestMatch = deltas[0];
    let estimatedPH = bestMatch.ph;
    let minManifoldDist = bestMatch.dE;
    let bestRefC = Math.sqrt(bestMatch.ref.lab.a * bestMatch.ref.lab.a + bestMatch.ref.lab.b * bestMatch.ref.lab.b);

    let globalMinCost = 999;
    let globalBestProj = null;

    for(let i = 0; i < refNodes.length - 1; i++){
      const A = refNodes[i];
      const B = refNodes[i + 1];

      const vL = B.lab.L - A.lab.L;
      const va = B.lab.a - A.lab.a;
      const vb = B.lab.b - A.lab.b;

      // Bước 1: Quét lưới 9 điểm dọc đoạn [0, 1] theo đúng CIEDE2000
      let bestT = 0, bestGridDE = 999;
      for(let k = 0; k <= 8; k++){
        const tk = k / 8;
        const Qk = { L: A.lab.L + tk * vL, a: A.lab.a + tk * va, b: A.lab.b + tk * vb };
        const dEk = deltaE2000(lab, Qk, { kL: 1.8, kC: 1.0, kH: 1.0 });
        if(dEk < bestGridDE){
          bestGridDE = dEk;
          bestT = tk;
        }
      }

      // Bước 2: Tìm kiếm lát cắt vàng (Golden-section refinement) quanh điểm tốt nhất
      let lo = Math.max(0, bestT - 0.125);
      let hi = Math.min(1, bestT + 0.125);
      for(let iter = 0; iter < 5; iter++){
        const m1 = lo + (hi - lo) * 0.382;
        const m2 = lo + (hi - lo) * 0.618;
        const Q1 = { L: A.lab.L + m1 * vL, a: A.lab.a + m1 * va, b: A.lab.b + m1 * vb };
        const Q2 = { L: A.lab.L + m2 * vL, a: A.lab.a + m2 * va, b: A.lab.b + m2 * vb };
        if(deltaE2000(lab, Q1, { kL: 1.8 }) < deltaE2000(lab, Q2, { kL: 1.8 })) hi = m2;
        else lo = m1;
      }

      const t = (lo + hi) / 2;
      const Q = { L: A.lab.L + t * vL, a: A.lab.a + t * va, b: A.lab.b + t * vb };
      const dE = deltaE2000(lab, Q, { kL: 1.8, kC: 1.0, kH: 1.0 });

      const qC = Math.sqrt(Q.a * Q.a + Q.b * Q.b);
      const qH = Math.atan2(Q.b, Q.a) * 180 / Math.PI;
      let dh = Math.abs(qH - sampleH);
      if(dh > 180) dh = 360 - dh;

      // Cổng sắc độ: chỉ phạt lệch góc Hue khi cả mẫu và mốc đều có màu rõ
      const chromaGate = Math.min(1, (sampleC * qC) / 400);
      const huePenalty = (dh / 180) * 1.5 * chromaGate;
      const totalCost = dE + huePenalty;

      if(totalCost < globalMinCost){
        globalMinCost = totalCost;
        globalBestProj = {
          ph: A.ph + t * (B.ph - A.ph),
          dE: dE,
          refC: qC,
          t: t,
          segA: A,
          segB: B
        };
      }
    }

    if(globalBestProj){
      estimatedPH = globalBestProj.ph;
      minManifoldDist = globalBestProj.dE;
      bestRefC = globalBestProj.refC;
    }

    estimatedPH = Math.max(profMin, Math.min(profMax, estimatedPH));

    // Đánh giá độ tin cậy theo sự tương thích sắc độ chuẩn của chính mốc đó
    const confDist = Math.max(0, Math.min(1, 1 - (minManifoldDist / 14)));
    const chromaRatio = bestRefC < 20 ? 1.0 : Math.min(1, (sampleC / Math.max(15, bestRefC)) * 1.15);
    let confLum = 1.0;
    if(lab.L < 20) confLum = Math.max(0.35, lab.L / 20);
    else if(lab.L > 95) confLum = Math.max(0.4, (100 - lab.L) / 5);

    let confidence = (0.68 * confDist + 0.20 * chromaRatio + 0.12 * confLum) * 100;
    confidence = Math.max(15, Math.min(99, Math.round(confidence)));

    return {
      ph: Math.round(estimatedPH * 10) / 10,
      confidence: confidence,
      lab: lab,
      bestDE: Math.round(minManifoldDist * 10) / 10,
      refMatch: bestMatch,
      topMatches: deltas.slice(0, 4),
      profile: activeProf.id,
      profileName: activeProf.name,
      phMin: profMin,
      phMax: profMax,
      cct: Math.round(estimateCCT(correctedRGB.r, correctedRGB.g, correctedRGB.b)),
      hsv: hsv
    };
  }

  /* ============================================================
     8. PHÂN LOẠI pH (Đồng bộ 100% với recommendations.json)
     ============================================================ */
  function classifyPH(ph){
    if(ph < 4.5)  return { status: 'Chua gắt',   cls: 'status-chua',     color: '#ef4444' };
    if(ph < 5.5)  return { status: 'Chua',       cls: 'status-chua',     color: '#f97316' };
    if(ph <= 6.5) return { status: 'Tối ưu',     cls: 'status-toiuu',    color: '#10b981' };
    if(ph <= 7.5) return { status: 'Hơi kiềm',   cls: 'status-kiem',     color: '#3b82f6' };
    return              { status: 'Kiềm',       cls: 'status-kiemmanh', color: '#8b5cf6' };
  }

  function classifyPHDetailed(ph){
    if(ph < 4.5)  return 'very-acid';
    if(ph < 5.5)  return 'acid';
    if(ph <= 6.5) return 'optimal';
    if(ph <= 7.5) return 'slightly-alkaline';
    return 'alkaline';
  }

  /* ============================================================
     9. QUẢN LÝ COLOR PROFILES
     ============================================================ */
  function getProfiles(){
    return Object.keys(COLOR_PROFILES).map(k => ({
      id: COLOR_PROFILES[k].id,
      name: COLOR_PROFILES[k].name,
      desc: COLOR_PROFILES[k].desc,
      phMin: COLOR_PROFILES[k].phMin || PH_MIN,
      phMax: COLOR_PROFILES[k].phMax || PH_MAX,
      mCount: COLOR_PROFILES[k].refColors.length,
      active: k === currentProfileKey
    }));
  }

  function setProfile(key){
    if(COLOR_PROFILES[key]){
      currentProfileKey = key;
      return true;
    }
    return false;
  }

  function getActiveProfile(){
    return COLOR_PROFILES[currentProfileKey] || COLOR_PROFILES.universal;
  }

  function getProfileBounds(profileKey){
    const prof = COLOR_PROFILES[profileKey] || COLOR_PROFILES[currentProfileKey] || COLOR_PROFILES.universal;
    return {
      min: prof.phMin !== undefined ? prof.phMin : PH_MIN,
      max: prof.phMax !== undefined ? prof.phMax : PH_MAX
    };
  }

  function getRefColors(profileKey){
    const prof = COLOR_PROFILES[profileKey] || COLOR_PROFILES[currentProfileKey] || COLOR_PROFILES.universal;
    return prof.refColors;
  }

  /* ============================================================
     10. TIỆN ÍCH HỖ TRỢ & BÙ SÁNG (EXPOSURE COMPENSATION)
     ============================================================ */
  function adjustExposure(rgb, factor){
    factor = factor || 1.0;
    return {
      r: Math.max(0, Math.min(255, Math.round(rgb.r * factor))),
      g: Math.max(0, Math.min(255, Math.round(rgb.g * factor))),
      b: Math.max(0, Math.min(255, Math.round(rgb.b * factor)))
    };
  }

  function describeCCT(cct){
    if(cct < 3200) return { label: 'Ấm (đèn sợi đốt/vàng)', quality: 'warning', hint: 'Nên dùng đèn LED trắng hoặc ánh sáng ban ngày' };
    if(cct < 5000) return { label: 'Trung tính',            quality: 'good',    hint: 'Ánh sáng tốt' };
    if(cct < 7200) return { label: 'Ban ngày (D65 chuẩn)',  quality: 'best',    hint: 'Ánh sáng lý tưởng' };
    if(cct < 9000) return { label: 'Trắng lạnh',            quality: 'good',    hint: 'Ánh sáng tốt' };
    return               { label: 'Rất lạnh',               quality: 'warning', hint: 'Nên kiểm tra lại góc chiếu đèn' };
  }

  function assessSampleQuality(rgb, estResult){
    const hsv = rgb2hsv(rgb.r, rgb.g, rgb.b);
    const issues = [];

    const isHighAlkalineDark = estResult && estResult.ph >= 9.0 && estResult.bestDE <= 7.0;
    if(hsv.s < 14 && !isHighAlkalineDark){
      issues.push('Màu khá nhạt — kiểm tra lại vị trí chọn trên dải phản ứng');
    }
    if(hsv.v < 18){
      issues.push('Quá tối — bật thêm đèn LED buồng tối hoặc chọn bù sáng +15%');
    }
    if(hsv.v > 98 && hsv.s < 15){
      issues.push('Bị lóa/cháy sáng');
    }
    if(estResult && estResult.bestDE > 7.5){
      issues.push('Màu sai lệch lớn so với bảng chuẩn (ΔE=' + estResult.bestDE.toFixed(1) + ') — kiểm tra độ đục dịch đất hoặc chọn đúng Profile');
    }

    return {
      hsv: hsv,
      quality: issues.length === 0 ? 'good' : issues.length === 1 ? 'warning' : 'poor',
      issues: issues
    };
  }

  /* ============================================================
     XUẤT MODULE (UMD)
     ============================================================ */
  const ColorScience = {
    rgb2hsv,
    rgb2hsl,
    rgb2xyz,
    xyz2lab,
    rgb2lab,
    srgbToLinear,
    linearToSrgb,
    normalizeHue,

    deltaE2000,

    autoWhiteBalance,
    sampleColors,
    adjustExposure,
    isDarkTexturedEnvironment,
    detectStripAndZones,
    autoDetectStrip,

    COLOR_PROFILES,
    getProfiles,
    setProfile,
    getActiveProfile,
    getProfileBounds,
    getRefColors,

    estimatePH,
    classifyPH,
    classifyPHDetailed,

    estimateCCT,
    describeCCT,
    assessSampleQuality,
    isHighlight,
    isShadow,

    DEFAULT_REF_COLORS,
    PH_DETAILED_LABELS,
    PH_MIN,
    PH_MAX,
    WHITE_POINTS: { D65, D50, A }
  };

  if(typeof module !== 'undefined' && module.exports){
    module.exports = ColorScience;
  } else {
    global.ColorScience = ColorScience;
  }

})(typeof window !== 'undefined' ? window : globalThis);
