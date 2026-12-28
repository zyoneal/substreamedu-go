import type { InternalAxiosRequestConfig } from 'axios';
import { axiosService } from './AxiosService';

const upload = () => {
  const form = new FormData();
  form.append('file', new Blob(['1'], { type: 'text/plain' }), 'a.srt');
  return form;
};

// Services build paths both as `/api/...` and `api/...` on top of baseURL "/".
// A `//api/...` address would be read by the browser as another host.
describe('axiosService on the installed axios', () => {
  it.each(['/api/dictionary/items', 'api/dictionary/items'])('sends %s to the current origin', (url) => {
    expect(axiosService.getUri({ url })).toBe('/api/dictionary/items');
  });

  it('keeps an uploaded file as form data', async () => {
    const form = upload();
    let sent: InternalAxiosRequestConfig | undefined;
    await axiosService.post('/api/subtitles/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      adapter: async (config) => {
        sent = config;
        return { data: null, status: 200, statusText: 'OK', headers: {}, config };
      },
    });

    expect(sent?.data).toBe(form);
    expect(String(sent?.headers.getContentType())).not.toContain('application/json');
  });
});
