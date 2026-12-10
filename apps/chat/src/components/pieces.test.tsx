// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/preact';
import { Bubble } from './pieces';

afterEach(cleanup);

describe('video links as buttons (2026-12-05)', () => {
  it('shows YouTube / Drive links as a "Watch the video" button and other links as text', () => {
    render(
      <Bubble
        message={{
          key: 'a',
          sender: 'ai',
          body:
            'English video:\nhttps://youtu.be/J93ZeoVG-9U?si=x\nVietnamese video:\nhttps://drive.google.com/file/d/1x5/view?usp=drive_link\nMore: https://sim-point.jp/help',
        }}
        answeredByAiLabel="Answered by AI"
        lang="en"
        videoLabel="Watch the video"
      />,
    );
    const videos = screen.getAllByRole('link', { name: /Watch the video/ });
    expect(videos.map((a) => a.getAttribute('href'))).toEqual([
      'https://youtu.be/J93ZeoVG-9U?si=x',
      'https://drive.google.com/file/d/1x5/view?usp=drive_link',
    ]);
    expect(screen.getByRole('link', { name: 'https://sim-point.jp/help' })).toBeTruthy();
    expect(screen.getByText(/English video:/)).toBeTruthy();
  });
});

describe('rule guide files (2026-12-10)', () => {
  it('shows our rule-file images inline, other sites as plain links, and PDFs as a button', () => {
    render(
      <Bubble
        message={{
          key: 'b',
          sender: 'ai',
          body:
            'Guide:\nhttps://abc.supabase.co/storage/v1/object/public/rule-files/9f.png\nOther: https://tracker.example/pixel.png\nhttps://abc.supabase.co/storage/v1/object/public/rule-files/1a.pdf',
        }}
        answeredByAiLabel="Answered by AI"
        lang="en"
        videoLabel="Watch the video"
        pdfLabel="Open the guide (PDF)"
      />,
    );
    const imgs = document.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.getAttribute('src')).toContain('/rule-files/9f.png');
    expect(screen.getByRole('link', { name: 'https://tracker.example/pixel.png' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open the guide \(PDF\)/ }).getAttribute('href')).toContain('1a.pdf');
  });
});
