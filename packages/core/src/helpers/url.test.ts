import { describe, expect, it } from 'vitest';
import { isWebUrl, pictureUrl, shortUrl, siteOf, urlKey, urlsInText, webUrl } from './url';

describe('url (#765)', () => {
  it('takes web addresses only, not what runs code or names no host', () => {
    expect(['https://x.com', 'HTTP://x.com/a?b#c', 'https://x.com/a b.jpg'].every(isWebUrl)).toBe(
      true
    );
    const others = ['javascript:alert(1)', 'data:text/html,x', 'https://', 'https:///x', 'x.com'];
    expect([...others, 'https://[x', ' https://x.com', '', undefined, 1].filter(isWebUrl)).toEqual(
      []
    );
    expect(webUrl(' https://x.com ')).toBe('https://x.com');
    expect(webUrl(' javascript:alert(1)')).toBeUndefined();
  });

  it('takes pictures in place too, for src', () => {
    expect(pictureUrl('https://x.com/a.png')).toBe('https://x.com/a.png');
    expect(pictureUrl('data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
    expect(pictureUrl('data:text/html,x')).toBeUndefined();
  });

  it('compares links by host in any case, path as written', () => {
    expect(urlKey('https://www.X.com/a/')).toBe('x.com/a');
    expect(urlKey('http://x.com/a')).toBe('x.com/a');
    expect(urlKey('https://youtu.be/aB')).not.toBe(urlKey('https://youtu.be/Ab'));
    expect(urlKey('x.com')).toBe(urlKey('https://X.com/'));
  });

  it('shortens a link and names its site', () => {
    expect(shortUrl('HTTPS://www.example.com/a/')).toBe('example.com/a');
    expect(siteOf('https://user@www.example.com:8080/a')).toBe('example.com');
  });

  it('finds the links in a text, without the sentence’s punctuation', () => {
    expect(
      urlsInText('See https://x.com/a, (http://y.com/b) and https://w.org/C_(D). "https://z.com"')
    ).toEqual(['https://x.com/a', 'http://y.com/b', 'https://w.org/C_(D)', 'https://z.com']);
    expect(urlsInText('no links')).toEqual([]);
  });
});
