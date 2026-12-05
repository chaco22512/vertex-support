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
