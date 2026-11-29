import { expect, test, type Page } from '@playwright/test';

/** Run against a freshly seeded database: `pnpm db:reset`. */
const login = async (page: Page, email: string) => {
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', 'labelflow123');
  await page.click('button[type=submit]');
  await expect(page.getByText('Data Annotation')).toBeVisible();
};

test('admin sees database-backed dashboard', async ({ page }) => {
  await login(page, 'admin@labelflow.dev');
  await expect(page.getByText('Annotated items')).toBeVisible();
  await expect(page.getByText('Annotation Activity')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Datasets', exact: true }).first().click();
  await expect(page.getByText('Street Scenes — Object Detection')).toBeVisible();
});

test('annotator draws a bounding box and saves it', async ({ page }) => {
  await login(page, 'annotator@labelflow.dev');
  await page.goto('/tasks?scope=mine&status=IN_PROGRESS');
  const link = page.locator('tr', { hasText: 'Street Scenes' }).locator('a[href^="/tasks/"]').first();
  await link.click();
  const stage = page.getByTestId('annotation-stage');
  await expect(stage).toBeVisible();
  await page.getByRole('button', { name: /^car/ }).first().click();
  const before = await page.getByTestId('bbox').count();
  const box = await stage.boundingBox();
  if (!box) throw new Error('stage not visible');
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.75, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('bbox')).toHaveCount(before + 1);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Annotations saved')).toBeVisible();
});

test('reviewer approves a submitted task', async ({ page }) => {
  await login(page, 'reviewer@labelflow.dev');
  await page.goto('/reviews');
  await page.getByRole('button', { name: 'Start reviewing' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();
});
