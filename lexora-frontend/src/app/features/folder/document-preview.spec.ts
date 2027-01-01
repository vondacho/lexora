import { keepEmptyLines } from './document-preview';

describe('letter edited in the preview', () => {
  it('keeps its empty lines in the PDF', () => {
    expect(keepEmptyLines('<p>a</p><p></p><p style="text-align: right"></p><p>b</p>'))
      .toBe('<p>a</p><p>&nbsp;</p><p style="text-align: right">&nbsp;</p><p>b</p>');
  });
});
