import { test, expect } from '@playwright/test';

test('la page d’accueil répond sans erreur HTTP', async ({ page }) => {
  const response = await page.goto('./', { waitUntil: 'domcontentloaded' });
  expect(response, 'Aucune réponse HTTP reçue').not.toBeNull();
  expect(response.status(), `HTTP ${response.status()} sur la page d’accueil`).toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();
});

test('la page ne déborde pas horizontalement sur le viewport testé', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body?.scrollWidth ?? 0,
    title: document.title,
  }));
  expect(dimensions.document, `Débordement horizontal : ${JSON.stringify(dimensions)}`)
    .toBeLessThanOrEqual(dimensions.viewport + 2);
});

test('les liens internes visibles ont une destination exploitable', async ({ page, request }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  // GitHub Pages project sites live under /NOVANOD/, not at the origin root.
  const sitePrefix = new URL(process.env.SITE_URL || 'https://novanod6.github.io/NOVANOD/').href;
  const hrefs = await page.locator('a[href]').evaluateAll((nodes, prefix) =>
    [...new Set(nodes.map(a => a.href).filter(Boolean))]
      .filter(href => href.startsWith(prefix))
      .slice(0, 30), sitePrefix
  );
  for (const href of hrefs) {
    const response = await request.get(href, { failOnStatusCode: false, timeout: 15000 });
    expect(response.status(), `Lien interne en erreur : ${href}`).toBeLessThan(400);
  }
});

test('aucune exception JavaScript non gérée au chargement', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});
    


test('admin : écran de connexion et identité visuelle chargent correctement', async ({ page }) => {
  const response = await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);
  await expect(page.locator('#screen-login')).toBeVisible();
  await expect(page.locator('.header-brand')).toBeVisible();
  const palette = await page.locator(':root').evaluate(el => {
    const css = getComputedStyle(el);
    return {
      cream: css.getPropertyValue('--cream-bg').trim(),
      burgundy: css.getPropertyValue('--dark-brown').trim(),
    };
  });
  expect(palette.cream.toLowerCase()).toBe('#fffbd0');
  expect(palette.burgundy.toLowerCase()).toBe('#3b1420');
  await page.screenshot({ path: 'artifacts/admin-login.png', fullPage: true });
});

test('admin : contrôles visuels et panneaux Appwrite/IA sont présents', async ({ page }) => {
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.device-tab[data-device="phone"] svg')).toHaveCount(1);
  await expect(page.locator('.device-tab[data-device="tablet"] svg')).toHaveCount(1);
  await expect(page.locator('.device-tab[data-device="desktop"] svg')).toHaveCount(1);
  await expect(page.locator('#btn-orient-portrait svg')).toHaveCount(1);
  await expect(page.locator('#btn-orient-landscape svg')).toHaveCount(1);
  await expect(page.locator('.analysis-action .analysis-icon').first()).toHaveCount(1);
  await expect(page.locator('.analysis-action')).toHaveCount(12);
  await expect(page.locator('#analysis-extra-type')).toHaveCount(1);
  const iconStyle = await page.locator('.analysis-action .analysis-icon').first().evaluate(el => getComputedStyle(el).backgroundImage);
  expect(iconStyle).toContain('data:image/webp;base64,');
  const spriteLoaded = await page.locator('.analysis-action .analysis-icon').first().evaluate(el => new Promise(resolve => {
    const match = getComputedStyle(el).backgroundImage.match(/url\(["']?(data:image\/webp;base64,[A-Za-z0-9+/=]+)["']?\)/);
    if (!match) return resolve(false);
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth === 216 && image.naturalHeight === 288);
    image.onerror = () => resolve(false);
    image.src = match[1];
  }));
  expect(spriteLoaded, 'Le sprite WebP original des 12 boutons doit être décodable').toBe(true);
  const revealPane = async paneId => page.evaluate(id => {
    document.getElementById('screen-login')?.classList.add('hidden');
    document.getElementById('screen-admin')?.classList.remove('hidden');
    document.querySelectorAll('.dash-pane').forEach(pane => pane.classList.remove('active'));
    document.querySelectorAll('.dash-tabs .dash-tab[data-pane]').forEach(tab => tab.classList.remove('active'));
    document.getElementById(id)?.classList.add('active');
    document.querySelector('.dash-tabs .dash-tab[data-pane="'+id+'"]')?.classList.add('active');
  }, paneId);
  await revealPane('pane-preview');
  await page.screenshot({ path: 'artifacts/admin-controls.png', fullPage: true });
  await revealPane('pane-analytics');
  await page.screenshot({ path: 'artifacts/admin-analytics.png', fullPage: true });
  await revealPane('pane-functions');
  await page.screenshot({ path: 'artifacts/admin-appwrite.png', fullPage: true });
  await revealPane('pane-assistant');
  await page.screenshot({ path: 'artifacts/admin-assistant.png', fullPage: true });
  await revealPane('pane-analytics');
  await page.screenshot({ path: 'artifacts/admin-reports.png', fullPage: true });
});

test('admin : le JavaScript ne contient pas d’erreur au chargement', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  expect(response).not.toBeNull();
  await page.waitForTimeout(1200);
  expect(errors, errors.join('\\n')).toEqual([]);
});

test('site public : captures des formats téléphone, tablette et ordinateur', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.screenshot({ path: `artifacts/public-${testInfo.project.name}.png`, fullPage: true });
  const size = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(size.document).toBeLessThanOrEqual(size.viewport + 2);
});

test('admin : aucun avertissement Passkey prématuré avant interaction', async ({ page }) => {
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(300);
  const messages = await page.evaluate(() => [
    document.querySelector('#login-status')?.textContent || '',
    document.querySelector('#fingerprint-status')?.textContent || '',
    document.querySelector('#passkey-list')?.textContent || '',
  ].join(' '));
  expect(messages).not.toMatch(/aucune (empreinte|passkey)/i);
});

test('admin : les cinq profils IA spécialisés sont disponibles', async ({ page }) => {
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  const roles = page.locator('#assistant-role option');
  await expect(roles).toHaveCount(6);
  await expect(page.locator('#assistant-role')).toContainText('Expert Appwrite');
  await expect(page.locator('#assistant-role')).toContainText('Expert Performance');
  await expect(page.locator('#assistant-role')).toContainText('Expert Accessibilité');
  await expect(page.locator('#assistant-role')).toContainText('Expert SEO');
  await expect(page.locator('#assistant-role')).toContainText('Expert DevOps');
});

test('admin : les rapports tabulaires restent lisibles sur un écran mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  const metrics = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'report-document';
    probe.style.width = '100%';
    probe.innerHTML = '<div class="report-table-scroll"><table class="report-structured-table"><thead><tr><th>Rubrique</th><th>Constat</th></tr></thead><tbody><tr><th>Performance mobile</th><td>Le temps de chargement doit être amélioré sans couper les mots ni faire déborder la page.</td></tr><tr><th>Accessibilité</th><td>Les contrôles doivent conserver un contraste suffisant et rester utilisables au clavier.</td></tr></tbody></table></div>';
    document.body.appendChild(probe);
    const table = probe.querySelector('table');
    const cell = probe.querySelector('td');
    const result = {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      report: probe.scrollWidth,
      reportClient: probe.clientWidth,
      display: getComputedStyle(table).display,
      wordBreak: getComputedStyle(cell).wordBreak,
      overflowWrap: getComputedStyle(cell).overflowWrap,
    };
    probe.remove();
    return result;
  });
  expect(metrics.document, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.viewport + 2);
  expect(metrics.report, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.reportClient + 2);
  expect(metrics.wordBreak).toBe('normal');
  expect(metrics.overflowWrap).toBe('break-word');
  await page.evaluate(() => {
    document.getElementById('screen-login')?.classList.add('hidden');
    document.getElementById('screen-admin')?.classList.remove('hidden');
    document.querySelectorAll('.dash-pane').forEach(pane => pane.classList.remove('active'));
    document.querySelectorAll('.dash-tabs .dash-tab[data-pane]').forEach(tab => tab.classList.remove('active'));
    document.getElementById('pane-analytics')?.classList.add('active');
    document.querySelector('.dash-tabs .dash-tab[data-pane="pane-reports"]')?.classList.add('active');
    const host = document.getElementById('analysis-history');
    if (host) host.innerHTML = '<article class="report-card"><div class="report-card-head">Rapport mobile · preuve d’affichage</div><div class="report-document"><div class="report-table-scroll"><table class="report-structured-table"><thead><tr><th>Rubrique</th><th>Constat</th></tr></thead><tbody><tr><th>Performance mobile</th><td>Le temps de chargement doit être amélioré sans couper les mots ni faire déborder la page.</td></tr><tr><th>Accessibilité</th><td>Les contrôles doivent conserver un contraste suffisant et rester utilisables au clavier.</td></tr></tbody></table></div></div></article>';
  });
  await page.screenshot({ path: 'artifacts/admin-reports-mobile.png', fullPage: true });
});


test('pages confidentialité et conditions répondent et ne débordent pas sur mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['privacy.html', 'terms.html']) {
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response, 'Aucune réponse HTTP pour '+path).not.toBeNull();
    expect(response.status(), 'HTTP '+response.status()+' sur '+path).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
    const size = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth
    }));
    expect(size.document, 'Débordement mobile sur '+path+': '+JSON.stringify(size))
      .toBeLessThanOrEqual(size.viewport + 2);
  }
});

test('admin mobile : boutons et champs restent de taille raisonnable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  const sizes = await page.evaluate(() => {
    const button = document.querySelector('#btn-login');
    const input = document.querySelector('#admin-email');
    return {
      buttonHeight: button?.getBoundingClientRect().height || 0,
      inputHeight: input?.getBoundingClientRect().height || 0,
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth
    };
  });
  expect(sizes.buttonHeight, JSON.stringify(sizes)).toBeLessThanOrEqual(70);
  expect(sizes.inputHeight, JSON.stringify(sizes)).toBeLessThanOrEqual(65);
  expect(sizes.document, JSON.stringify(sizes)).toBeLessThanOrEqual(sizes.viewport + 2);
});

test('admin : outils de maintenance et liens des pages légales sont présents', async ({ page }) => {
  await page.goto('admin.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#btn-admin-export-diagnostics')).toHaveCount(1);
  await expect(page.locator('#btn-admin-copy-checklist')).toHaveCount(1);
  await expect(page.locator('#btn-admin-check-pages')).toHaveCount(1);
  await expect(page.locator('a[href="./privacy.html"]')).toHaveCount(1);
  await expect(page.locator('a[href="./terms.html"]')).toHaveCount(1);
});

test('fusion : captures réelles et contrôle des placements scène C / NOD’S ROOM', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const viewports = [
    { name: 'phone-portrait', width: 390, height: 844 },
    { name: 'phone-landscape', width: 844, height: 390 },
    { name: 'tablet-portrait', width: 768, height: 1024 },
    { name: 'tablet-landscape', width: 1024, height: 768 },
    { name: 'desktop', width: 1440, height: 900 },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('fusion.html', { waitUntil: 'domcontentloaded' });
    const video = page.locator('#nod-video');
    await expect(video).toBeVisible();
    await video.evaluate(el => el.addEventListener('loadedmetadata', () => {}, { once: true }));
    await page.waitForFunction(() => {
      const v = document.querySelector('#nod-video');
      return v && v.videoWidth > 0 && v.videoHeight > 0;
    }, { timeout: 30000 });
    // L'interaction du personnage n'est disponible qu'après l'écran de chargement
    // initial, qui recouvre volontairement la vidéo pendant sa préparation.
    await expect(page.locator('#intro-loader')).toHaveClass(/is-hidden/, { timeout: 15000 });
    expect(pageErrors, `Erreur JavaScript sur ${viewport.name}: ${pageErrors.join(' | ')}`).toEqual([]);
    pageErrors.length = 0;
    await page.screenshot({ path: `artifacts/fusion-${viewport.name}-scene-d.png` });
    await expect.poll(async () => page.locator('#nod-hotspot').evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(0);
    const hotspotShape = await page.locator('#nod-hotspot').evaluate(el => {
      const v = document.querySelector('#nod-video');
      const scale = Math.min(innerWidth / v.videoWidth, innerHeight / v.videoHeight);
      const rw = v.videoWidth * scale, rh = v.videoHeight * scale;
      const ox = (innerWidth - rw) / 2, oy = (innerHeight - rh) / 2;
      const box = el.getBoundingClientRect();
      return {
        clip: getComputedStyle(el).clipPath,
        ratios: {
          left: (box.left - ox) / rw,
          top: (box.top - oy) / rh,
          width: box.width / rw,
          height: box.height / rh,
        },
      };
    });
    expect(hotspotShape.clip, JSON.stringify(hotspotShape)).toContain('polygon');
    expect(hotspotShape.ratios.left, JSON.stringify(hotspotShape)).toBeCloseTo(0.102, 2);
    expect(hotspotShape.ratios.top, JSON.stringify(hotspotShape)).toBeCloseTo(0.6005, 2);
    expect(hotspotShape.ratios.width, JSON.stringify(hotspotShape)).toBeCloseTo(0.287, 2);
    expect(hotspotShape.ratios.height, JSON.stringify(hotspotShape)).toBeCloseTo(0.0578, 2);
    await page.locator('#nod-hotspot').click({ force: true });
    await expect(page.locator('#scene-c-ui')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(250);
    const scene = await page.locator('#scene-c-layout').evaluate(el => {
      const r = el.getBoundingClientRect();
      const room = document.querySelector('#nods-room-direct').getBoundingClientRect();
      const panel = el.querySelector('.scene-c-panel').getBoundingClientRect();
      return {
        viewport: { width: innerWidth, height: innerHeight },
        scene: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        room: { left: room.left, top: room.top, right: room.right, bottom: room.bottom, width: room.width, height: room.height },
        panel: { left: panel.left, top: panel.top, right: panel.right, bottom: panel.bottom },
        actionWidth: el.querySelector('.scene-c-action').getBoundingClientRect().width,
        hotspot: document.querySelector('#nod-hotspot').getBoundingClientRect().toJSON(),
      };
    });
    expect(scene.scene.left, JSON.stringify(scene)).toBeGreaterThanOrEqual(-2);
    expect(scene.scene.top, JSON.stringify(scene)).toBeGreaterThanOrEqual(-2);
    expect(scene.scene.right, JSON.stringify(scene)).toBeLessThanOrEqual(viewport.width + 2);
    expect(scene.scene.bottom, JSON.stringify(scene)).toBeLessThanOrEqual(viewport.height + 2);
    expect(scene.room.left, JSON.stringify(scene)).toBeGreaterThanOrEqual(scene.scene.left - 2);
    expect(scene.room.right, JSON.stringify(scene)).toBeLessThanOrEqual(scene.scene.right + 2);
    // NOD'S ROOM doit avoir exactement la largeur utile des trois boutons du bloc.
    expect(Math.abs(scene.room.width - scene.actionWidth), JSON.stringify(scene)).toBeLessThanOrEqual(1.5);
    // Dans c.mp4, la pointe gauche de la flèche est vers 69% de la largeur
    // et son axe est vers 82.4% de la hauteur : NOD'S ROOM doit la toucher visuellement.
    expect(scene.room.right, JSON.stringify(scene)).toBeLessThanOrEqual(scene.scene.left + scene.scene.width * 0.70);
    expect(scene.room.right, JSON.stringify(scene)).toBeGreaterThanOrEqual(scene.scene.left + scene.scene.width * 0.66);
    const roomCenterY = (scene.room.top + scene.room.bottom) / 2;
    const roomCenterRatioY = (roomCenterY - scene.scene.top) / scene.scene.height;
    expect(roomCenterRatioY, JSON.stringify(scene)).toBeGreaterThanOrEqual(0.80);
    expect(roomCenterRatioY, JSON.stringify(scene)).toBeLessThanOrEqual(0.85);
    await page.screenshot({ path: `artifacts/fusion-${viewport.name}-scene-c.png` });
    await page.locator('#nods-room-direct').click({ force: true });
    const roomFrame = page.locator('#nod-room-frame');
    await expect(roomFrame).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `artifacts/fusion-${viewport.name}-nods-room.png` });
    const roomButton = roomFrame.contentFrame().locator('button.retro-btn-retour').first();
    await expect(roomButton).toBeVisible();
    const backBox = await roomButton.boundingBox();
    expect(backBox, viewport.name + ' : bouton RETOUR sans dimensions').not.toBeNull();
    expect(backBox.x, JSON.stringify(backBox)).toBeGreaterThanOrEqual(-1);
    expect(backBox.x + backBox.width, JSON.stringify(backBox)).toBeLessThanOrEqual(viewport.width + 1);
    // Vérifie l'action réelle : RETOUR doit fermer l'iframe et réafficher la scène C.
    await roomButton.click();
    await expect(roomFrame).toBeHidden({ timeout: 5000 });
    await expect(page.locator('#scene-c-ui')).toBeVisible();
  }
});


test('accueil : accès Profil et menu compte disponibles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#novanod-topbar .top-profile-button')).toBeVisible();
  await expect(page.locator('#novanod-topbar .top-menu-button')).toBeVisible();
  await page.locator('#novanod-topbar .top-menu-button').click();
  await expect(page.locator('#novanod-menu-backdrop')).toHaveClass(/open/);
  await expect(page.locator('#novanod-menu')).toContainText('Notifications');
  await expect(page.locator('#novanod-menu')).toContainText('Portefeuille');
  await page.locator('#novanod-menu button').filter({ hasText: 'Paramètres' }).click();
  await expect(page.locator('#screen-settings')).toHaveClass(/active/);
  await expect(page.locator('#screen-orders')).toHaveCount(1);
  await expect(page.locator('#screen-wallet')).toHaveCount(1);
});
