export type FontStyle = 'normal' | 'italic';
export type FontFormat = 'ttf' | 'otf';

export interface FontVariantRecord {
  id: string;
  family: string;
  normalizedFamily: string;
  aliases: string[];
  weight: number;
  style: FontStyle;
  format: FontFormat;
  fileName: string;
  cdnUrl: string;
  objectKey: string;
  glyphRanges: string[];
  variantKey: string;
  isActive: boolean;
  isDeleted: boolean;
}

export interface FontRegistryFamily {
  aliases: string[];
  weights: number[];
  styles: FontStyle[];
  files: Record<string, string>;
  cdnFiles: Record<string, string>;
  variants: Array<{
    key: string;
    weight: number;
    style: FontStyle;
    format: FontFormat;
    file: string;
    cdnUrl: string;
    glyphRanges: string[];
    isActive: boolean;
  }>;
}

export interface FontRegistryDocument {
  version: number;
  updatedAt: string;
  defaultFallbackFamily: string;
  families: Record<string, FontRegistryFamily>;
}

export interface FontManifestItem {
  id: string;
  label: string;
  family: string;
  path: string;
  weight: number;
  style: FontStyle;
  format: FontFormat;
}

export interface FontResolveRequestItem {
  family: string;
  weight?: number;
  style?: FontStyle;
}

export interface FontResolveResultItem {
  requestedFamily: string;
  requestedWeight: number;
  requestedStyle: FontStyle;
  resolved: boolean;
  family: string;
  weight: number;
  style: FontStyle;
  cdnUrl: string;
  fileName: string;
  reason: string;
  /**
   * found    = the requested family exists on the CDN
   * missing  = it does not; this item carries the default fallback font instead
   * fallback = an extra font added on purpose (CJK coverage), not something the script asked for
   */
  status?: 'found' | 'missing' | 'fallback';
  /** The matched CDN font has CJK or kana glyphs (so a CJK fallback must not replace it). */
  coversCjk?: boolean;
}
