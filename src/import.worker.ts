import { setLocale, type Locale } from './i18n';
import { ingestFiles } from './parsers';

export async function parse({
  data,
}: {
  data: { files: File[]; includeDms: boolean; locale: Locale };
}) {
  try {
    await setLocale(data.locale);
    const result = await ingestFiles(
      data.files,
      (progress) => self.postMessage({ progress }),
      undefined,
      { includeDms: data.includeDms },
    );
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
}
self.onmessage = parse;
