import type { Rect } from './layout';
import { palette } from './palette';
import type { Pix } from './gfx/pix';
import type { RailLayout } from './types';

/**
 * Отрезок пробежки, который нельзя проскочить за долю секунды.
 * from ближе к камере, to ближе к горизонту.
 */
export type DepartLinger = {
  from: number;
  to: number;
};

export type GroundTone = {
  tone: number;
  dirt: boolean;
};

/**
 * Сэмплер земли под подошвой объекта. Реализацию даёт картинка,
 * сцена подставляет `plainAt`, если своей земли нет.
 */
export type GroundAt = (
  x: number,
  y: number,
  field: Rect,
  track: Rect,
) => GroundTone;

/** Заливка поля, когда у картинки нет своей земли. */
export const plainAt: GroundAt = (): GroundTone => ({
  tone: palette.field,
  dirt: false,
});

/** Открытая вода в точке кадра: море, пруд, пена. */
export type WaterAt = (
  x: number,
  y: number,
  field: Rect,
  track: Rect,
) => boolean;

/**
 * Земля одной картинки. Папка уровня её пишет, сцена рисует.
 * Дорожка — низ того же листа. Нет земли — поле и дорожка одной заливкой.
 */
export type Ground = {
  panorama?(width: number, sky: number, earth: number, field: Rect): Pix;
  backdrop(width: number, skyH: number, fieldH: number): Pix;
  /**
   * Прозрачный лист поверх домов. Живое дерево ближе фасада:
   * на узком окне крона заходит на избу и должна её закрывать.
   * Нет метода — этот слой скрыт.
   */
  front?(width: number, skyH: number, fieldH: number): Pix;
  track(width: number, height: number, fieldH: number): Pix;
  at: GroundAt;
  /**
   * Открытая вода в точке кадра: море или пруд, вместе с пеной.
   * Нет метода — воды нет, граната рвётся как на земле.
   */
  water?: WaterAt;
  /**
   * Граната на этой воде играет фонтан.
   * false — вода остаётся для брода, разрыв как на суше.
   * Нет поля — фонтан.
   */
  grenadeSplash?: boolean;
  /** Множитель всплеска на этой воде. Нет метода — полный размер. */
  waterScale?(x: number, y: number, field: Rect, track: Rect): number;
  /**
   * Ступни пробежки победы на этой строке кадра.
   * Нет метода — середина дороги.
   */
  depart?(y: number, field: Rect): number;
  /**
   * Дальний участок пробежки. from — ещё прямая, to — сдвиг кончен.
   * Между ними ступни идут со скоростью бега к горизонту.
   * Нет метода — путь ровный и укладывается в запись победы.
   */
  departLinger?(field: Rect): DepartLinger | null;
  rails(width: number, height: number): RailLayout;
};
