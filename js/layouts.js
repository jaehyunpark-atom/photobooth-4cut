// 사진 구도. 좌표는 최종 이미지(px) 기준.
export const MARGIN = 30, GAP = 20, FOOTER = 150;

/** cols x rows 격자. stagger: 홀수 열을 아래로 내리는 단차(px). copies: 같은 스트립을 옆으로 복제. */
function grid(name, cols, rows, pw, ph, stagger = 0, copies = 1) {
  const stripW = 2 * MARGIN + cols * pw + (cols - 1) * GAP;
  const height = MARGIN + rows * ph + (rows - 1) * GAP + stagger + MARGIN + FOOTER;
  const slots = [];
  for (let c = 0; c < copies; c++) {
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        slots.push({
          x: c * stripW + MARGIN + col * (pw + GAP),
          y: MARGIN + r * (ph + GAP) + (col % 2 ? stagger : 0),
          w: pw, h: ph, shot: r * cols + col,
        });
      }
    }
  }
  return { name, w: stripW * copies, h: height, slots, shots: cols * rows };
}

export const LAYOUTS = [
  grid('세로 4컷', 1, 4, 540, 405),
  grid('세로 3컷', 1, 3, 540, 405),
  grid('세로 2컷', 1, 2, 540, 405),
  grid('2x2 (4컷)', 2, 2, 480, 360),
  grid('2x2 지그재그 (4컷)', 2, 2, 480, 360, 60),
  grid('2x3 (6컷)', 2, 3, 420, 315),
  grid('가로 4컷', 4, 1, 360, 270),
  grid('1컷 크게', 1, 1, 900, 675),
  grid('4x6 인화지 (세로 4컷 x2)', 1, 4, 540, 405, 0, 2),
];
