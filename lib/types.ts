export type FetchResult = {
  url: string;
  status: number;
  contentType: string;
  body: string;
  truncated: boolean;
};

export type PageFetcher = (
  url: string,
  init: { accept: string },
) => Promise<FetchResult>;

export type GenerateResult =
  | {
      ok: true;
      origin: string;
      finalUrl: string;
      pageCount: number;
      warnings: string[];
      thin: boolean;
      llmsTxt: string;
      llmsFullTxt: string;
    }
  | {
      ok: false;
      code: string;
      error: string;
    };
