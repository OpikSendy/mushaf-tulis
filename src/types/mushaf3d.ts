import type * as THREE from "three";
import type { ReadingAtmosphere } from "@/app/page";
import type { QariId } from "@/data/qaris";
import type {
  AudioTrack,
  MushafPageData,
  MushafVerseMeta,
  WritingTarget,
} from "@/types/quran";

export const REKAL_DIMENSIONS = {
  vAngleDeg: 27,
  vAngleRad: (27 * Math.PI) / 180,
  pivotY: 0.18,
  pivotZ: 0.0,
  wingLength: 0.36,
  wingDepthZ: 0.42,
  boardThickness: 0.018,
  frontLedgeInnerZ: 0.194,
  frontLedgeThickness: 0.012,
  frontLedgeHeight: 0.014,
  legSpanHalfX: 0.18 / Math.tan((27 * Math.PI) / 180),
} as const;

export const MUSHAF_3D_DIMENSIONS = {
  pageWidth: 0.255,
  pageHeight: 0.365,
  coverOverhang: 0.008,
  coverInnerMargin: 0.008,
  coverThickness: 0.008,
  coverClearanceY: 0.002,
  pageStackThickness: 0.02,
  activePageGapY: 0.002,
  activePageArchHeight: 0.007,
  gutterGapHalf: 0.02,
  spineRadius: 0.016,
  dimDropY: -0.13,
  cameraPos: [0, 0.68, 0.72] as const,
  cameraTarget: [0, 0.22, 0] as const,
  cameraFov: 40,
} as const;

export type Mushaf3DViewMode = "2d" | "3d";

export interface MushafChapterInfo {
  id: number;
  nameArabic: string;
  nameSimple: string;
}

/**
 * Three.js UV bounding box (u in [0,1] left->right, v in [0,1] bottom->top)
 * for a single line segment belonging to a verse on a rendered Mushaf page.
 */
export interface AyatUVRect {
  verseKey: string;
  surahNumber: number;
  verseNumber: number;
  lineNumber: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface MushafPageTextureData {
  pageNumber: number;
  atmosphere: ReadingAtmosphere;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  hitRects: AyatUVRect[];
  disposed: boolean;
}

export interface SelectedAyatDetail {
  verse: MushafVerseMeta;
  surahNameSimple: string;
  surahNameArabic: string;
  side: "left" | "right";
}

export interface TafsirAyatItem {
  ayat: number;
  teks: string;
}

export interface TafsirSurahRelation {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
}

export interface TafsirSurahData {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi: string;
  audioFull: Record<string, string>;
  tafsir: TafsirAyatItem[];
  suratSelanjutnya: TafsirSurahRelation | false;
  suratSebelumnya: TafsirSurahRelation | false;
}

export interface TafsirSurahResponse {
  code: number;
  message: string;
  data: TafsirSurahData;
}

export interface RekalStand3DProps {
  atmosphere: ReadingAtmosphere;
  dimmed?: boolean;
}

export interface NatureSanctuaryEnv3DProps {
  atmosphere: ReadingAtmosphere;
  dimmed?: boolean;
}

export interface MushafBook3DProps {
  rightPageNo: number;
  leftPageNo: number;
  rightData: MushafPageData | null;
  leftData: MushafPageData | null;
  chapters: Record<number, MushafChapterInfo>;
  atmosphere: ReadingAtmosphere;
  ribbonPage: number;
  selectedVerseKey: string | null;
  flipDirection: "next" | "prev" | null;
  flipVersion: number;
  dimmed?: boolean;
  onSelectAyat: (detail: SelectedAyatDetail) => void;
  onFlipComplete?: () => void;
}

export interface AyatTafsirOverlayProps {
  selectedAyat: SelectedAyatDetail | null;
  selectedQariId: QariId;
  activeAudioKey: string | null;
  onToggleAudio: (track: AudioTrack) => void;
  onSendToWriting: (target: WritingTarget) => void;
  onClose: () => void;
}

export interface Mushaf3DStudioProps {
  rightPageNo: number;
  leftPageNo: number;
  rightData: MushafPageData | null;
  leftData: MushafPageData | null;
  chapters: Record<number, MushafChapterInfo>;
  loading: boolean;
  error: string | null;
  ribbonPage: number;
  atmosphere: ReadingAtmosphere;
  selectedQariId: QariId;
  activeAudioKey: string | null;
  zenMode?: boolean;
  onGoToPage: (targetPage: number, dir?: "next" | "prev") => void;
  onNextSpread: () => void;
  onPrevSpread: () => void;
  onToggleRibbon: (pageNo: number) => void;
  onSwitchTo2D: () => void;
  onToggleAudio: (track: AudioTrack) => void;
  onSendToWriting: (target: WritingTarget) => void;
}
