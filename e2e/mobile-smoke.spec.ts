import { expect, test } from '@playwright/test';

const TARGET_GAMES = [
  'Skull King',
  'Century: Spice Road',
  'Wingspan',
  'Classic Art',
  'Splendor',
  'Flip 7',
  'Flip 7: With a Vengeance',
] as const;

test.describe('Mobile 375x812 smoke & 3D card containment', () => {
  test('onboards guest, launches solo bots across 4 games, and keeps flipped cards contained', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await page.locator('input[placeholder="e.g. Anirudh"]').fill('MobileQA');
    await page.getByRole('button', { name: 'Enter Table' }).click();
    await expect(page.getByText('Ready for game night, MobileQA?')).toBeVisible();

    const homeScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(homeScrollWidth, 'Home horizontal overflow at 375px').toBeLessThanOrEqual(376);

    const switchPlayerBox = await page.locator('button[aria-label="Switch player"]').boundingBox();
    expect(switchPlayerBox, 'Switch player button missing bounding box').not.toBeNull();
    expect(
      switchPlayerBox!.x + switchPlayerBox!.width,
      'Home header Switch player button clipped on right edge at 375px',
    ).toBeLessThanOrEqual(375);

    for (const gameName of TARGET_GAMES) {
      await page.goto('/');
      const card = page
        .locator('div.rounded-2xl')
        .filter({ has: page.getByRole('heading', { name: gameName, exact: true }) })
        .first();
      await expect(card).toBeVisible();

      await card.getByRole('button', { name: 'Solo Bots' }).click();
      await expect(page).toHaveURL(/\/room\/[A-Z0-9]+/);

      const flipBtn = page.locator('button[aria-label^="Flip "]:visible').first();
      await expect(flipBtn).toBeVisible({ timeout: 15_000 });

      const scrollWidthBefore = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidthBefore, `${gameName} horizontal overflow before flip`).toBeLessThanOrEqual(
        376,
      );

      await flipBtn.scrollIntoViewIfNeeded();
      await flipBtn.click();

      const flippedInner = page.locator('.card-3d-inner.is-flipped').first();
      await expect(flippedInner).toBeAttached({ timeout: 5_000 });
      // Allow the 380ms rotateY(180deg) transition to settle before measuring bounding boxes.
      await page.waitForTimeout(550);

      const containment = await page.evaluate(() => {
        const flipped = document.querySelector('.card-3d-inner.is-flipped');
        if (!flipped) return null;
        const scene = flipped.closest('.card-3d-scene');
        const back = flipped.querySelector('.card-3d-back');
        if (!scene || !back) return null;
        const sceneRect = scene.getBoundingClientRect();
        const backRect = back.getBoundingClientRect();
        const backStyle = window.getComputedStyle(back);
        return {
          sceneBottom: sceneRect.bottom,
          sceneRight: sceneRect.right,
          sceneTop: sceneRect.top,
          sceneLeft: sceneRect.left,
          backBottom: backRect.bottom,
          backRight: backRect.right,
          backTop: backRect.top,
          backLeft: backRect.left,
          overflowY: backStyle.overflowY,
          scrollWidth: document.documentElement.scrollWidth,
        };
      });

      expect(containment, `${gameName} missing flipped .card-3d-back/.card-3d-scene`).not.toBeNull();
      expect(containment!.overflowY, `${gameName} card back overflowY`).toMatch(/hidden|clip|auto/);
      expect(containment!.backBottom, `${gameName} card back bottom overflow`).toBeLessThanOrEqual(
        containment!.sceneBottom + 2,
      );
      expect(containment!.backRight, `${gameName} card back right overflow`).toBeLessThanOrEqual(
        containment!.sceneRight + 2,
      );
      expect(containment!.backTop, `${gameName} card back top overflow`).toBeGreaterThanOrEqual(
        containment!.sceneTop - 2,
      );
      expect(containment!.backLeft, `${gameName} card back left overflow`).toBeGreaterThanOrEqual(
        containment!.sceneLeft - 2,
      );
      expect(
        containment!.scrollWidth,
        `${gameName} horizontal overflow after flip`,
      ).toBeLessThanOrEqual(376);
    }

    // Verify manual Close Table flow from Lobby at 375px with zero spurious 404s
    const roomNotFoundResponses: string[] = [];
    const onResponse = (res: import('@playwright/test').Response) => {
      if (res.status() === 404 && res.url().includes('/api/rooms/')) {
        roomNotFoundResponses.push(`${res.request().method()} ${res.url()}`);
      }
    };
    page.on('response', onResponse);

    await page.goto('/');
    const skCard = page
      .locator('div.rounded-2xl')
      .filter({ has: page.getByRole('heading', { name: 'Skull King', exact: true }) })
      .first();
    await skCard.getByRole('button', { name: 'Create Table' }).click();
    await expect(page).toHaveURL(/\/room\/[A-Z0-9]+/);
    const closeBtn = page.getByRole('button', { name: 'Close Table' });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await page.getByRole('button', { name: 'Confirm Close Table?' }).click();
    await expect(page.getByText('Table closed.')).toBeVisible();
    await page.waitForTimeout(400);
    page.off('response', onResponse);
    expect(
      roomNotFoundResponses,
      `Spurious 404s after Lobby close: ${roomNotFoundResponses.join(' | ')}`,
    ).toEqual([]);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });
});
