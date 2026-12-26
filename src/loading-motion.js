// Inline in the splash so the scene can move while the game module downloads.
;(() => {
  const scene = document.querySelector('.loading-scene')
  const picture = scene.querySelector('img')
  // The expressions and shadow belong to the picture, even in the still pose.
  const reveal = () => scene.classList.add('has-art')
  if (picture.complete && picture.naturalWidth) reveal()
  else picture.addEventListener('load', reveal, { once: true })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rock = scene.querySelector('.loading-rock')
  const bouquet = scene.querySelector('.loading-bouquet')
  const rabbit = scene.querySelector('.loading-rabbit')
  const backdrop = scene.querySelector('.loading-scenery')
  const wind = scene.querySelector('.loading-wind')

  // Coordinates in each source picture. The outline stops at the ribbon roots.
  // Each loop has a front fold (four cubics, outside then back inside). Its
  // two ends give the joining x, both heights, two quadratic controls and,
  // optionally, how far the fabric goes behind the fold. Each loose piece
  // has a box and a silhouette. The first three are petals, the last a leaf.
  // Flower boxes give x, y, width, height and any visible stem or green tip.
  const layouts = {
    1672: {
      bounds: [0, 0, 1440, 941],
      armBounds: [290, 90, 1150, 851],
      waist: [410, 941],
      paper: [700, 941],
      flowers: {
        upright: [707, 157, 90, 163, 'M61 94Q54 70 35 25'],
        crown: [843, 136, 234, 228],
        highSprig: [1054, 194, 154, 183],
        middleSprig: [1108, 339, 133, 142, 'M87 14L94 3L97 5L94 10Z'],
        lowSprig: [1037, 502, 110, 97],
        nearCheek: [710, 290, 175, 136],
        leftBud: [677, 395, 178, 184],
        frontBud: [904, 327, 222, 219],
        smallDaisy: [963, 575, 106, 82],
        frontDaisy: [802, 473, 200, 168],
      },
      rabbit: {
        bounds: [1362, 405, 292, 274],
        chin: [1446, 652],
        body: 'M1395 559Q1422 508 1477 513Q1522 514 1541 549C1558 563 1568 635 1535 652L1559 689H1368L1389 632Q1352 593 1395 559Z',
        ears: [
          [1474, 516, 'M1452 521C1446 473 1478 424 1514 421C1546 418 1543 464 1497 517L1490 527Z'],
          [
            1527,
            536,
            'M1510 528C1531 483 1565 447 1607 447C1644 447 1642 481 1614 510C1587 537 1564 536 1538 553L1523 555Z',
          ],
        ],
      },
      torso: 'M0 0H690L701 248L728 312L674 550L623 690L518 950H0Z',
      arms: 'M693 80L701 248L722 306L696 366L676 418L613 531L603 660Q493 675 470 635L342 722L306 777Q383 876 479 883L480 970H1440V80Z',
      figure: [
        'M66 265C64 154 166 62 263 137L276 123Q278 48 330 45Q371 11 437 20L477 47C558 -37 740 38 671 210L698 252',
        'Q670 192 731 135L778 145L797 177L834 190Q890 77 958 124L1028 146Q1092 145 1099 217L1185 154L1244 180L1235 235',
        'L1287 240V480L1250 543L1161 591V676L1105 679Q1066 710 961 743L1030 795V840L961 827Q941 889 867 887L899 964H366',
        'L294 879L180 767L134 778L125 742L177 713Q148 631 233 592Q118 560 151 360Q69 340 66 265Z',
      ],
      ribbons: [
        {
          bounds: [1196, 233, 239, 332],
          top: [1252, 269, 328, 1260, 268, 1319, 287, 0.62],
          lower: [1216, 539, 490, 1264, 516, 1300, 471],
          // prettier-ignore
          fold: [
            1275, 268, 1344, 268, 1404, 293, 1404, 348, 1404, 395, 1351, 430, 1305, 473,
            1338, 438, 1359, 397, 1359, 355, 1359, 309, 1326, 270,
          ],
        },
        {
          bounds: [977, 585, 306, 281],
          top: [1129, 616, 655, 1143, 618, 1174, 654],
          lower: [994, 819, 807, 1008, 824, 1063, 817],
          // prettier-ignore
          fold: [
            1157, 622, 1216, 638, 1252, 687, 1252, 728, 1252, 804, 1127, 848, 1026, 828,
            1104, 815, 1206, 742, 1206, 680, 1206, 651, 1184, 635,
          ],
          shelf: 700,
        },
      ],
      pieces: [
        [941, 73, 110, 65, 'M949 119Q960 98 994 92Q1016 68 1042 92Q1003 150 949 119Z'],
        [1255, 367, 73, 67, 'M1263 426Q1255 373 1301 375L1317 374C1329 405 1304 434 1263 426Z'],
        [1031, 706, 94, 64, 'M1038 753C1038 733 1074 706 1117 716Q1089 782 1038 753Z', 706],
        [1069, 160, 80, 63, 'M1079 215Q1068 151 1142 177Q1126 175 1108 197Q1088 212 1079 215Z'],
      ],
    },
    1374: {
      bounds: [0, 0, 1240, 1130],
      armBounds: [250, 365, 990, 765],
      waist: [330, 995],
      paper: [590, 1080],
      flowers: {
        upright: [648, 429, 70, 131, 'M30 90Q32 61 63 22'],
        crown: [735, 407, 198, 193],
        highSprig: [901, 471, 124, 141],
        middleSprig: [944, 589, 122, 110],
        lowSprig: [889, 717, 96, 82],
        nearCheek: [619, 539, 149, 112],
        leftBud: [577, 625, 159, 157],
        frontBud: [775, 572, 191, 181],
        smallDaisy: [830, 781, 92, 68],
        frontDaisy: [683, 696, 177, 136],
      },
      rabbit: {
        bounds: [1164, 588, 210, 206],
        chin: [1231, 773],
        body: 'M1191 708Q1208 665 1249 668Q1291 669 1307 695C1322 721 1326 759 1304 774L1313 804H1173L1189 762Q1163 735 1191 708Z',
        ears: [
          [1255, 670, 'M1237 675C1233 641 1256 606 1286 601C1307 598 1304 632 1272 671L1266 680Z'],
          [
            1296,
            688,
            'M1282 680C1295 649 1325 622 1351 622C1377 621 1376 647 1351 668C1336 681 1318 686 1304 696L1290 698Z',
          ],
        ],
      },
      torso: 'M0 0H770L761 404L743 467L610 644L530 841L421 1010H0Z',
      arms: 'M763 354L761 404L734 467L719 458L708 430L670 446L642 535L609 584L560 605L489 722L492 802L392 747L271 836L332 961L371 994L398 1120H1240V354Z',
      figure: [
        'M12 281C19 147 115 73 222 148Q232 66 297 46Q340 12 419 21L448 59C522 -36 756 25 664 225L728 303Q772 326 780 386',
        'Q847 366 927 441Q1020 396 1087 414V710L1035 761L1030 823L974 824Q965 869 855 904L905 942V993L860 990Q838 1047 763 1050L778 1075L682 1110L420 1095L391 1013L134 1006L88 912',
        'L96 886L20 865Q36 757 99 751Q57 668 147 619L185 605C101 564 106 470 110 399Q14 384 12 281Z',
      ],
      ribbons: [
        {
          bounds: [1025, 401, 207, 345],
          top: [1041, 434, 497, 1047, 433, 1104, 465, 0.68],
          lower: [1050, 720, 667, 1082, 701, 1112, 649],
          // prettier-ignore
          fold: [
            1055, 433, 1125, 433, 1201, 471, 1201, 531, 1201, 585, 1144, 622, 1107, 672,
            1139, 628, 1162, 584, 1161, 536, 1160, 477, 1113, 434,
          ],
        },
        {
          bounds: [858, 749, 270, 260],
          top: [995, 776, 816, 1011, 778, 1031, 819],
          lower: [874, 973, 959, 889, 978, 934, 968],
          // prettier-ignore
          fold: [
            1027, 790, 1065, 806, 1100, 837, 1100, 875, 1100, 942, 998, 997, 901, 979,
            963, 964, 1055, 887, 1055, 831, 1055, 812, 1044, 802,
          ],
          shelf: 819,
        },
      ],
      pieces: [
        [801, 330, 93, 64, 'M808 377Q817 356 842 350Q863 324 887 347Q849 402 808 377Z'],
        [1056, 511, 79, 71, 'M1064 570Q1058 517 1110 520L1126 519Q1134 585 1064 570Z'],
        [884, 881, 89, 60, 'M892 923C892 903 933 881 965 893Q941 955 892 923Z'],
        [894, 406, 78, 56, 'M902 454Q893 395 964 423Q947 417 931 440Q922 453 902 454Z'],
      ],
    },
    941: {
      bounds: [0, 380, 941, 1100],
      armBounds: [140, 733, 801, 747],
      waist: [245, 1407],
      paper: [405, 1430],
      flowers: {
        upright: [478, 775, 69, 133, 'M57 89L49 24'],
        crown: [577, 774, 171, 164],
        highSprig: [726, 814, 119, 134],
        middleSprig: [768, 921, 109, 113, 'M85 17L92 5L96 4L94 11Z'],
        lowSprig: [711, 1047, 96, 77],
        nearCheek: [474, 881, 134, 101],
        leftBud: [444, 961, 137, 136],
        frontBud: [616, 915, 167, 162],
        smallDaisy: [659, 1103, 83, 63],
        frontDaisy: [539, 1023, 150, 126],
      },
      rabbit: {
        bounds: [720, 542, 185, 181],
        chin: [779, 703],
        body: 'M744 648Q761 612 792 616Q827 614 841 637C857 658 856 691 841 705L848 734H729L743 697Q717 667 744 648Z',
        ears: [
          [798, 617, 'M783 622C780 593 805 557 824 556C847 555 842 585 813 618L808 626Z'],
          [831, 629, 'M820 625C832 586 857 571 875 570C899 569 897 598 869 619L839 638L829 637Z'],
        ],
      },
      torso: 'M0 380H610L581 757L532 849L403 1043L376 1180L329 1420H0Z',
      arms: 'M582 720L581 757L558 805L535 798L522 768L491 777L465 880L439 907L376 1023L377 1116L272 1040L159 1111Q192 1237 273 1317L254 1475H941V720Z',
      figure: [
        'M-35 560Q34 477 145 510Q168 408 290 407L314 440Q360 384 445 407Q562 477 504 592L537 624Q605 670 599 757',
        'Q670 728 742 792L764 827L838 782L881 803L870 855L910 864V928L868 1036L851 1136L812 1160V1220L700 1234L677 1375L607 1372L620 1436L286 1464L251 1427L131 1420L-34 1320',
        'V1088L19 1073Q-3 986 76 949L90 939Q4 885 29 746L-36 727Z',
      ],
      ribbons: [
        {
          bounds: [799, 849, 185, 322],
          top: [868, 881, 908, 872, 881, 887, 905, 0.59],
          lower: [814, 1147, 1104, 854, 1128, 886, 1075],
          // prettier-ignore
          fold: [
            874, 881, 920, 884, 959, 916, 959, 969, 959, 1014, 916, 1055, 884, 1092,
            907, 1062, 920, 1021, 920, 976, 920, 927, 901, 890,
          ],
        },
        {
          bounds: [631, 1147, 269, 245],
          top: [778, 1167, 1205, 794, 1167, 811, 1205],
          lower: [646, 1356, 1342, 661, 1359, 706, 1352],
          // prettier-ignore
          fold: [
            805, 1172, 839, 1179, 871, 1207, 871, 1243, 871, 1307, 771, 1376, 671, 1360,
            747, 1344, 833, 1267, 833, 1214, 833, 1194, 823, 1180,
          ],
        },
      ],
      pieces: [
        [598, 699, 102, 66, 'M605 749Q619 721 643 717Q668 697 693 716Q653 778 605 749Z', 739],
        [837, 772, 69, 53, 'M844 812Q845 777 883 780L899 782Q893 835 844 812Z'],
        [696, 1237, 96, 66, 'M703 1286C706 1256 752 1237 784 1249Q754 1316 703 1286Z'],
        [737, 770, 80, 63, 'M745 825Q741 754 810 790Q790 785 772 813Q751 815 745 825Z'],
      ],
    },
  }

  const percent = (n, extent) => (100 * n) / extent + '%'
  function pivot(el, [x, y]) {
    el.style.transformOrigin = percent(x, picture.naturalWidth) + ' ' + percent(y, picture.naturalHeight)
  }

  function layer(x, y, width, height, canvas = document.createElement('canvas')) {
    canvas.width = width
    canvas.height = height
    Object.assign(canvas.style, {
      left: percent(x, picture.naturalWidth),
      top: `var(--lane, ${percent(y, picture.naturalHeight)})`,
      width: percent(width, picture.naturalWidth),
      height: percent(height, picture.naturalHeight),
    })
    const ctx = canvas.getContext('2d')
    ctx.translate(-x, -y)
    return ctx
  }

  // Continue the scenery between the two exposed edges of each row. This
  // keeps the straight edge of the wooden shelf intact under crossing petals.
  function scenery(x, y, w, h, path, shelfY = Infinity, ribbon) {
    const ctx = layer(x, y, w, h)
    if (ribbon) ctx.drawImage(ribbon.source, 0, ribbon.y)
    else ctx.drawImage(picture, 0, 0)
    // Keep an intact colour sample at the edge, even by the tablet ear.
    ctx.beginPath()
    ctx.rect(x + 1, y + 1, w - 2, h - 2)
    ctx.clip()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.lineJoin = 'round'
    ctx.lineWidth = ribbon ? 16 : 9
    ctx.stroke(path)
    ctx.fill(path)
    return fillGaps(ctx, x, y, shelfY, ribbon)
  }

  function fillGaps(ctx, x, y, shelfY = Infinity, ribbon) {
    const { width: w, height: h } = ctx.canvas
    const pixels = ctx.getImageData(0, 0, w, h)
    const data = pixels.data
    const soft = []
    for (let row = 1; row < h - 1; row++) {
      const start = row * w * 4
      const end = start + (w - 1) * 4
      // Fill separate spans to preserve the scenery between the ears.
      for (let a = start; a < end;) {
        while (a < end && data[a + 7] === 255) a += 4
        let b = a + 4
        while (b < end && data[b + 3] !== 255) b += 4
        // Never sample the fabric at a join. Use the other side of the loop,
        // or the wood above it if it also runs off the portrait's right edge.
        const anchor = ribbon && (row < h / 2 ? ribbon.top[0] : ribbon.lower[0])
        const seam = ribbon && x + (a - start) / 4 <= anchor
        const left = seam ? (b === end ? (picture.naturalWidth - x - 2) * 4 : b) : a
        for (let p = a + 4; p < b; p += 4) {
          const t = b === end ? 0 : (p - a) / (b - a)
          for (let c = 0; c < 3; c++) data[p + c] = data[left + c] * (1 - t) + data[b + c] * t
          data[p + 3] = 255
          if (row + y < shelfY || row + y > shelfY + 68) soft.push(p)
        }
        a = b
      }
    }
    // Blend in the surrounding colours above and below, except at the shelf.
    const stride = 4 * w
    for (let pass = 0; pass < 18; pass++) {
      for (const p of soft) {
        for (let i = p; i < p + 3; i++) {
          const sum = data[i - 4] + data[i + 4] + data[i - stride] + data[i + stride]
          data[i] += (sum / 4 - data[i]) * 1.65
        }
      }
    }
    ctx.putImageData(pixels, 0, 0)
    return ctx.canvas
  }

  // The wind pushes the ribbon sideways before it lifts.
  const sidewaysLead = 0.8
  // Two edges of the satin meet at the folds. Each pair of control points
  // follows the same gust with a delay along the loop, preserving its width.
  function ribbonShape({ fold, top, lower }, phase = 0, strength = 0) {
    const points = fold.slice()
    for (let i = 0; i < 12; i++) {
      const t = Math.min(i, 12 - i) / 6
      const wave = phase - t * Math.PI
      // The short folds are stiffer than the fabric in the middle of the arc.
      const freedom = strength * Math.sin(Math.PI * t) ** 2.3
      points[2 * i] -= swing * freedom * Math.sin(wave + sidewaysLead)
      points[2 * i + 1] -= lift * freedom * Math.sin(wave)
    }
    // Keep the tangents continuous where the two curves of each edge meet.
    for (const i of [6, 7, 18, 19]) {
      const shift = (points[i - 2] - fold[i - 2] + points[i + 2] - fold[i + 2]) / 2
      const correction = points[i] - fold[i] - shift
      points[i - 2] += correction
      points[i + 2] += correction
    }
    const outer = new Path2D()
    outer.moveTo(points[0], points[1])
    outer.bezierCurveTo(...points.slice(2, 8))
    outer.bezierCurveTo(...points.slice(8, 14))
    const inner = new Path2D()
    inner.moveTo(points[12], points[13])
    inner.bezierCurveTo(...points.slice(14, 20))
    inner.bezierCurveTo(...points.slice(20), points[0], points[1])
    const face = new Path2D(outer)
    face.bezierCurveTo(...points.slice(14, 20))
    face.bezierCurveTo(...points.slice(20), points[0], points[1])
    // Both sides share a section of the same cubic. Split it at the point
    // where the back disappears behind the front, to keep the fold closed.
    function end([x, a, b, u, v, s, r], i, j, k, t) {
      const mix = (a, b) => a + t * (b - a)
      const axis = (p) => {
        const a = points[i + p],
          b = points[j + p],
          c = points[k + p],
          d = points[18 + p]
        const ab = mix(a, b)
        const abc = mix(ab, mix(b, c))
        return [ab, abc, mix(abc, mix(mix(b, c), mix(c, d)))]
      }
      const [x1, x2, tx] = axis(0)
      const [y1, y2, ty] = axis(1)
      const edge = new Path2D()
      edge.moveTo(x, a)
      edge.quadraticCurveTo(u, v, points[i], points[i + 1])
      const panel = new Path2D(edge)
      panel.bezierCurveTo(x1, y1, x2, y2, tx, ty)
      panel.quadraticCurveTo(s, r, x, b)
      panel.closePath()
      const rim = new Path2D()
      rim.moveTo(x, b)
      rim.quadraticCurveTo(s, r, tx, ty)
      return { panel, edge, rim, tx, ty }
    }
    const start = end(top, 0, 22, 20, top[7] ?? 1)
    return { face, outer, inner, start, tail: end(lower, 12, 14, 16, 0.5), points }
  }

  // Fine, stationary fibres catch the light as the broad reflection passes.
  function satinTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const tile = canvas.getContext('2d')
    for (let i = 0; i < 960; i++) {
      tile.fillStyle = i % 2 ? '#fff2bf09' : '#910f1807'
      tile.fillRect(Math.random() * 64, Math.random() * 64, 1, 2 + Math.random() * 6)
    }
    return tile.createPattern(tile.canvas, 'repeat')
  }

  const satin = satinTexture()
  function drawRibbon({ ctx, spec, bottom, blend }, phase, strength) {
    const { face, outer, inner, start, tail, points } = ribbonShape(spec, phase, strength)
    const { bounds, top, lower } = spec
    const [x, y] = points
    const [u, v] = points.slice(12)
    const gradient = (x1, y1, x2, y2, colors) => {
      const paint = ctx.createLinearGradient(x1, y1, x2, y2)
      colors.forEach(([stop, color]) => paint.addColorStop(stop, color))
      return paint
    }
    ctx.clearRect(...bounds)
    ctx.fillStyle = gradient(top[0], top[1], start.tx, start.ty, [
      [0, bottom ? '#ef402c' : '#ff7652'],
      [0.55, '#ed4532'],
      [1, '#c32427'],
    ])
    ctx.fill(start.panel)
    ctx.fillStyle = gradient(lower[0], lower[1], tail.tx, tail.ty, [
      [0, bottom ? '#df6750' : '#ff684a'],
      [0.52, '#ff9766'],
      [0.79, '#fff3ce'],
      [1, '#ffa572'],
    ])
    ctx.fill(tail.panel)
    ctx.fillStyle = gradient(x, y, x, v, [
      [0, '#fff3d4'],
      [0.12, '#ff9575'],
      [0.29, '#ff5245'],
      [0.58, '#eb3c30'],
      [0.8, '#f65b3c'],
      [1, '#dc3e30'],
    ])
    ctx.fill(face)
    // The soft glint rolls with the bend, along the weave of the fabric.
    const gleam = points[7] + lift * strength * Math.sin(phase + 0.7) - (bottom ? 0 : 20)
    ctx.fillStyle = gradient(points[6], gleam - 38, points[6] - 32, gleam + 38, [
      [0, '#fff3d700'],
      [0.5, '#fff3d79a'],
      [1, '#fff3d700'],
    ])
    ctx.fill(face)
    ctx.fillStyle = satin
    ctx.fill(face)
    ctx.fill(tail.panel)
    ctx.fill(start.panel)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#fff4d8dc'
    ctx.stroke(start.edge)
    ctx.strokeStyle = bottom ? '#ffd6aa66' : '#fff4d8dc'
    ctx.stroke(tail.rim)
    ctx.strokeStyle = gradient(x, y, u, v, [
      [0, '#fff9df'],
      [1, '#ffc999'],
    ])
    ctx.stroke(inner)
    ctx.strokeStyle = gradient(x, y, u, v, [
      [0, '#fff8d8'],
      [0.5, '#ff9b80'],
      [1, '#ba362760'],
    ])
    ctx.stroke(outer)
    ctx.stroke(tail.edge)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.drawImage(blend, bounds[0], bounds[1])
    ctx.globalCompositeOperation = 'source-over'
  }

  // Remove the painted arch from both the picture and the rocking figure.
  // Leave the fixed ends in the original art, next to the petals and paws.
  function prepareRibbon(figure, spec, offsetY, bottom) {
    const { bounds, shelf, top, lower } = spec
    const [x, y, w, h] = bounds
    const { face, start, tail } = ribbonShape(spec)
    const cut = new Path2D(face)
    cut.addPath(start.panel)
    cut.addPath(tail.panel)
    const patch = scenery(...bounds, cut, shelf, { source: figure.canvas, y: offsetY, top, lower })
    const background = patch.getContext('2d')
    const fade = layer(...bounds)
    const erase = layer(...bounds)
    erase.lineJoin = 'round'
    erase.lineWidth = 13
    erase.stroke(cut)
    erase.fill(cut)
    figure.save()
    figure.globalCompositeOperation = 'destination-out'
    // Let the new satin pick up the painted colour at its two fixed ends.
    // Everything past the joins, including the counter, stays in the scene.
    for (const [i, [anchor]] of [top, lower].entries()) {
      const row = y + (i * h) / 2
      erase.clearRect(x, row, anchor - x, h / 2)
      const alpha = fade.createLinearGradient(anchor, 0, anchor + 20, 0)
      alpha.addColorStop(0, 'black')
      alpha.addColorStop(1, 'transparent')
      fade.fillStyle = alpha
      fade.fillRect(x, row, w, h / 2)
    }
    background.globalCompositeOperation = 'destination-in'
    background.drawImage(erase.canvas, x, y)
    erase.globalCompositeOperation = 'destination-out'
    erase.drawImage(fade.canvas, x + 8, y)
    figure.drawImage(erase.canvas, x, y)
    figure.restore()
    backdrop.append(patch)
    const ctx = layer(...bounds)
    ctx.canvas.className = 'loading-ribbon'
    return { ctx, spec, bottom, blend: fade.canvas }
  }

  function mask(ctx, outline, feather) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.filter = 'blur(' + feather + 'px)'
    ctx.fill(new Path2D(outline), 'evenodd')
    ctx.restore()
  }

  function fadeBase(ctx, bounds, top, bottom) {
    const fade = ctx.createLinearGradient(0, top, 0, bottom)
    fade.addColorStop(0, 'transparent')
    fade.addColorStop(1, 'black')
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = fade
    ctx.fillRect(...bounds)
  }

  // Each contour uses percentages of its flower box. Leave a soft margin
  // outside the petals to cover their resting edges as they move.
  // The pivot is the stem's x at the base, the delay follows the gust from
  // the exposed right side to the sheltered flowers by the bear's cheek.
  const sprigs = {
    upright: ['lavender', 0.45, 0.86, 'M-4 -5H104V104H-4Z'],
    highSprig: [
      'lavender',
      -0.07,
      0,
      'M-3 100L1 54L12 49L15 34L34 24L43 10L63 3Q114 -31 113 8L109 34L91 41L77 54L65 67L45 80L40 98Z',
      'M1 94Q52 42 86 16',
    ],
    middleSprig: [
      'lavender',
      -0.1,
      0.23,
      'M-5 98L-6 41L8 30L23 14L51 3Q95 -17 111 -11L114 19L96 42L76 54L49 90L25 103Z',
    ],
    lowSprig: ['lavender', -0.13, 0.46, 'M-5 100L-4 44Q42 1 98 -7L109 12Q82 59 44 91L22 104Z'],
  }
  const blooms = {
    crown: [
      'tulip',
      0.28,
      0.54,
      'M-5 61Q-5 18 23 -4Q36 -11 50 0Q72 -4 77 19Q99 9 105 44Q94 86 53 103L23 104Q0 90 -5 61Z',
    ],
    nearCheek: ['daisy', 0.52, 0.94, 'M-4 77Q-9 10 25 14Q29 -13 56 3Q84 -6 85 25Q119 35 99 78L68 106H26Z'],
    leftBud: ['tulip', 0.54, 1, 'M-4 58Q-5 -2 29 1Q60 -13 82 14Q106 4 104 54L95 81L53 104Q-1 94 -4 58Z'],
    frontBud: ['tulip', 0.27, 0.74, 'M-3 62Q-4 14 42 -3Q63 -2 69 21Q92 13 96 41Q111 46 99 69Q74 113 31 102Z'],
    smallDaisy: ['daisy', 0.18, 0.63, 'M-3 69L13 7Q41 -16 61 11Q97 -2 99 36Q117 87 73 97Q14 115 -3 69Z'],
    frontDaisy: [
      'daisy',
      0.35,
      0.82,
      'M-4 58Q-2 34 14 32Q7 6 39 7Q65 -24 72 18Q100 10 97 43Q118 75 87 77Q83 98 68 93Q54 114 38 92Q10 104 14 65Z',
    ],
  }

  // The gaps between lavender buds expose the cheek, ribbon and leaves.
  // Isolate the violet petals inside each contour, retaining the fine stem
  // and a narrow, soft border of sunlit pixels. Only run when the art changes.
  function isolateSprig(ctx, stem, figure, top, bounds) {
    const [x, y, w, h] = bounds
    const image = ctx.getImageData(0, 0, w, h)
    const rgba = image.data
    for (let i = 0; i < rgba.length; i += 4) {
      const r = rgba[i]
      const g = rgba[i + 1]
      const b = rgba[i + 2]
      if (b < g + 12 || r < g + 5 || b < r - 36) rgba[i + 3] = 0
    }
    ctx.putImageData(image, 0, 0)
    // Include the gaps crossed by a stem and the highlights around each bud.
    ctx.lineWidth = 4
    if (stem) ctx.stroke(new Path2D(stem))
    ctx.resetTransform()
    const patch = layer(...bounds)
    patch.filter = 'blur(2px)'
    patch.drawImage(ctx.canvas, x, y)
    const edge = patch.getImageData(0, 0, w, h)
    for (let i = 3; i < edge.data.length; i += 4) edge.data[i] = (edge.data[i] - 8) * 6
    ctx.putImageData(edge, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(figure.canvas, -x, top - y)
    patch.filter = 'none'
    patch.drawImage(figure.canvas, 0, top)
    patch.globalCompositeOperation = 'destination-out'
    patch.filter = 'blur(.8px)'
    patch.drawImage(ctx.canvas, x, y)
    figure.drawImage(fillGaps(patch, x, y), x, y)
  }

  function flowerHeads(figure, layout) {
    function headLayer([name, [kind, base, delay, shape, stalk]]) {
      const [x, y, w, h, stem = stalk] = layout.flowers[name]
      const pad = 26
      const bounds = [x - pad, y - pad, w + 2 * pad, h + 2 * pad]
      const ctx = layer(...bounds)
      // Sample after clearing the drifting petals, before splitting the arms.
      ctx.drawImage(figure.canvas, 0, layout.bounds[1])
      ctx.translate(x, y)
      ctx.scale(w / 100, h / 100)
      mask(ctx, shape, 2.4)
      if (kind === 'lavender') isolateSprig(ctx, stem, figure, layout.bounds[1], bounds)
      const head = ctx.canvas
      head.className = 'loading-flower-head ' + kind
      head.style.transformOrigin = percent(pad + base * w, head.width) + ' ' + percent(pad + h, head.height)
      return { head, lag: delay * flowerLag, angle: value('--' + kind + '-sway') }
    }
    // Keep the original overlap at the foot of the sprigs. Capture the
    // foreground flowers before filling the gaps, then paint them last.
    const front = Object.entries(blooms).map(headLayer)
    return [...Object.entries(sprigs).map(headLayer), ...front]
  }

  let flowers
  let ribbons
  let elapsed = 0
  const styles = getComputedStyle(scene)
  const value = (name) => parseFloat(styles.getPropertyValue(name))
  const period = value('--ribbon-wave')
  const lag = value('--ribbon-lag')
  const flowerLag = value('--flower-lag')
  const lift = value('--ribbon-lift')
  const swing = value('--ribbon-swing')

  function flutter() {
    const entry = Math.sin((Math.min(1, elapsed / (period * 0.2)) * Math.PI) / 2)
    const breeze = 0.92 + 0.08 * Math.cos((Math.PI * elapsed) / period)
    // Follow the middle of the top ribbon, with a gentler return of each stem.
    for (const { head, angle, lag: delay } of flowers) {
      const wave = ((elapsed - delay) * 2 * Math.PI) / period - Math.PI / 2 + sidewaysLead
      const bend = Math.sin(wave) + 0.15 * Math.sin(2 * wave)
      head.style.transform = 'rotate(' + -angle * entry * breeze * bend + 'deg)'
    }
    ribbons.forEach((ribbon, i) => {
      const phase = ((elapsed - i * lag) * 2 * Math.PI) / period
      drawRibbon(ribbon, phase, entry * breeze * (ribbon.bottom ? 0.78 : 1))
    })
  }

  // Keep the paws, bow and wrapping together. Overlap the two layers inside
  // the fur of the upper arm, where the small elbow rotation is absorbed.
  function pose(figure, layout) {
    const [x, y] = layout.bounds
    const arms = layer(...layout.armBounds)
    arms.drawImage(figure.canvas, x, y)
    mask(arms, layout.arms, 3)
    mask(figure, layout.torso, 3)

    // The hem disappears behind the counter. Keep its straight edge still
    // even when the shoulders rise on the inhale.
    const edge = layout.waist[1]
    if (edge < picture.naturalHeight) fadeBase(figure, layout.bounds, edge - 48, edge - 6)
    pivot(rock, layout.waist)
    pivot(bouquet, layout.paper)
    rock.querySelector('canvas')?.remove()
    rock.prepend(figure.canvas)
    arms.canvas.className = 'loading-grip'
    bouquet.replaceChildren(
      arms.canvas,
      ...ribbons.map(({ ctx }) => ctx.canvas),
      ...flowers.map(({ head }) => head),
    )
  }

  function poseRabbit({ bounds, chin, body, ears }) {
    const [x, y, w, h] = bounds
    // Reuse the same animated nodes on orientation changes, including the
    // ear hinges. The face overlaps the roots and moves with the SVG eyes.
    const previous = rabbit.querySelectorAll('canvas')
    const outline = new Path2D()
    const pair = ears.map(([u, v, shape], i) => {
      outline.addPath(new Path2D(shape))
      const ear = layer(...bounds, previous[i])
      ear.drawImage(picture, 0, 0)
      mask(ear, shape, 0.9)
      ear.canvas.classList.add('loading-ear')
      ear.canvas.style.transformOrigin = percent(u - x, w) + ' ' + percent(v - y, h)
      return ear.canvas
    })
    backdrop.append(scenery(...bounds, outline))

    const head = layer(...bounds, previous[ears.length])
    head.drawImage(picture, 0, 0)
    mask(head, body, 1.5)
    // Blend into the fixed scarf above the paws resting on the counter.
    fadeBase(head, bounds, chin[1], y + h)
    head.canvas.className = 'loading-rabbit-body'
    pivot(rabbit, chin)
    if (!previous.length) {
      // Pick the first ear once per launch, keeping its role through rotation.
      pair[Math.floor(Math.random() * pair.length)].classList.add('ear-lead')
      rabbit.prepend(...pair, head.canvas)
    }
  }

  // Sample the CSS curves on one clock. Otherwise compositor transforms
  // can run ahead of the SVG lids during a long WebGL startup frame.
  function paceCharacters() {
    const parts = [rock, bouquet, rabbit]
    const tracks = parts.flatMap((part) => part.getAnimations({ subtree: true }))
    for (const track of tracks) track.pause()
    const maxStep = value('--frame-limit')
    let last = document.timeline.currentTime
    function tick(now) {
      if (!rock.querySelector('canvas')) return
      elapsed += Math.min(now - last, maxStep)
      for (const track of tracks) track.currentTime = elapsed
      flutter()
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  let current
  function prepareScene() {
    const layout = layouts[picture.naturalWidth]
    if (!layout || layout === current || scene.closest('[hidden]')) return
    const figure = layer(...layout.bounds)
    figure.drawImage(picture, 0, 0)
    backdrop.replaceChildren()
    wind.replaceChildren()
    const lanes = ['sky', 'ribbon', 'counter', 'leaf']
    layout.pieces.forEach(([left, top, w, h, shape, shelfY], i) => {
      const path = new Path2D(shape)
      const piece = layer(left, top, w, h)
      piece.fill(path)
      piece.globalCompositeOperation = 'source-in'
      piece.drawImage(picture, 0, 0)
      piece.canvas.className = 'loading-loose loose-' + lanes[i]

      // Remove each drifting piece from both the fixed and moving layers.
      const patch = scenery(left, top, w, h, path, shelfY)
      backdrop.append(patch)
      figure.drawImage(patch, left, top)
      wind.append(piece.canvas)
    })
    poseRabbit(layout.rabbit)
    flowers = flowerHeads(figure, layout)
    ribbons = layout.ribbons.map((spec, i) => prepareRibbon(figure, spec, layout.bounds[1], i === 1))
    flutter()
    mask(figure, layout.figure.join(' '), 6)
    pose(figure, layout)
    if (!current) paceCharacters()
    current = layout
  }

  picture.onload = prepareScene
  if (picture.complete) prepareScene()
})()
