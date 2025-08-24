export type ParseResult = {
  kind: string;
  rows: Record<string, any>[];
  columns?: string[];
  listFields?: string[];
  filterKey?: string | null;
};

export interface Parser {
  name: string;
  detect(json: any): boolean;
  normalize(json: any): ParseResult;
}
