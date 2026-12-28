import { Pix } from '../gfx/pix';
import { palette } from '../palette';

const colors: Record<string, number> = {
  '#': palette.line,
  d: palette.barkDark,
  b: palette.woodDark,
  o: palette.wood,
  a: palette.brickLite,
  '+': palette.woodLite,
  '*': palette.cream,
  s: palette.glass,
  '=': palette.iron,
  I: palette.ironLite,
};

// Обручи и клёпки рисуем в размере кадра. После слома от нижнего
// обруча до дна остаются те же пиксели на тех же местах.
function frame(top: string[], splinters: string[], bottom: string[]) {
  const w = top[0].length;
  const h = top.length + bottom.length;
  function paint(rows: string[]) {
    const pix = new Pix(w, h);
    const start = top.length - rows.length;
    for (const [y, row] of [...rows, ...bottom].entries()) {
      for (let x = 0; x < w; x += 1) {
        if (row[x] !== '.') {
          pix.px(x, start + y, colors[row[x]]);
        }
      }
    }
    return pix;
  }
  return { whole: paint(top), broken: paint(splinters) };
}

export const woodFrames = {
  near: frame(
    [
      '.....#######.....',
      '...##++***++##...',
      '..#+ooboaobooo#..',
      '.#*obaaoboaaobb#.',
      '.#+boooobooobdo#.',
      '.#a+*******++ob#.',
      '.#ba+booaoboodd#.',
      '#=s++baoobooobss#',
      '#sII========ssss#',
      '#ds=III=====sssd#',
      '#ob###########bd#',
      '#a+db++obaaobobd#',
      '#a+do+aobooodobd#',
      '#o+doaaoboaobobd#',
      '#oadb+aoboaobobd#',
    ],
    [
      '...#.........#...',
      '..#+...#....#+#..',
      '..#a#..+##..#ob#.',
      '.#+o#.#ob#.#dob#.',
      '#+bo##dbbd#dddo#.',
      '#a+d#######d+bob#',
      '#o+d+*#d#*+obobd#',
      '#oadb+a+boaobobd#',
    ],
    [
      '#=sdooaoboaobds=#',
      '#sII========ssss#',
      '.#s=II======sss#.',
      '.#bd#########dd#.',
      '.#o+bo+oboaobbd#.',
      '..#aboaoboobbd#..',
      '...##bbbbddd##...',
      '.....#######.....',
    ],
  ),
  far: frame(
    [
      '...####...',
      '.##+**+##.',
      '.#+obobo#.',
      '.#a+**+b#.',
      '#sII====s#',
      '#b######d#',
      '#a+boabod#',
      '#o+baobod#',
    ],
    // prettier-ignore
    [
      '..#....#..',
      '.#+#..#o#.',
      '#a+b##dbd#',
      '#o+b*#bod#',
    ],
    [
      '#oabaobod#',
      '#sII====s#',
      '.#s====s#.',
      '.#aobobd#.',
      '..#bbdd#..',
      '...####...',
    ],
  ),
};
