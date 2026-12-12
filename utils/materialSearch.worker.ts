import { createMaterialSearchIndex, type SearchRequest } from './materialSearchIndex';

let search: ReturnType<typeof createMaterialSearchIndex>;
self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  if (data.rows) search = createMaterialSearchIndex(data.rows);
  self.postMessage(search(data.query));
};
