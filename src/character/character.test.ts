import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterController, InteractionEvent, PoseId } from '../contracts';
import { POSE_IDS, REACTION_IDS, TEST_IDS } from '../contracts';
import { setLocale } from '../i18n';
import { activePose, createCharacter, createOutfitThumbnail, OUTFITS, outfitLabel } from '.';
import { SHOWN_MARK } from './controller';
import type { ReactionStage } from './reactions';
import { MAX_REACTION_MS, scriptFor } from './reactions';
import { baseSprite, patchesOf, variantOf, warmUpList } from './sprites';

let host: HTMLElement;
let character: CharacterController | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  character?.destroy();
  character = null;
  host.remove();
  setLocale('en');
  vi.useRealTimers();
});

async function mount(pose: PoseId = 'stand', outfit = OUTFITS[0]!.id, reducedMotion = false) {
  character = createCharacter(host, { reducedMotion });
  character.setPose(pose);
  character.setOutfit(outfit);
  // Decode (instant in jsdom) and the short grace period for the SVG image to paint.
  await vi.advanceTimersByTimeAsync(400);
  return character;
}

const zone = (root: Element, name: string): Element => {
  const found = root.querySelector(`[data-zone="${name}"]`);
  if (!found) throw new Error(`no ${name} zone`);
  return found;
};

function pointer(target: Element, type: string, x: number, y: number, id = 7): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(event, {
    pointerId: { value: id },
    pointerType: { value: 'touch' },
    isPrimary: { value: true },
  });
  target.dispatchEvent(event);
}

describe('character controller', () => {
  it('mounts the SVG root with the test hooks and no touch gestures for the browser', async () => {
    const c = await mount();
    const root = c.element;
    expect(host.contains(root)).toBe(true);
    expect(root.getAttribute('data-testid')).toBe(TEST_IDS.character);
    expect(root.getAttribute('viewBox')).toBe('0 0 400 600');
    expect(root.getAttribute('role')).toBe('img');
    expect(root.getAttribute('aria-label')).toBeTruthy();
    expect(root.style.touchAction).toBe('none');
    const zones = [...root.querySelectorAll('[data-zone]')].map((z) => z.getAttribute('data-zone'));
    expect(zones.sort()).toEqual(['body', 'face', 'feet', 'hand-left', 'hand-right', 'head']);
    for (const polygon of root.querySelectorAll('[data-zone]')) {
      expect(polygon.getAttribute('points')).toMatch(/\d/);
    }
  });

  it('shows the sprite of the pose and outfit, special poses keeping their own outfit', async () => {
    const c = await mount('stand', 'beach');
    const root = c.element;
    expect(root.dataset.sprite).toBe('stand-beach');
    expect(root.querySelector('image[data-on]')?.getAttribute('data-sprite')).toBe('stand-beach');

    c.setPose('lie-sleep');
    await vi.advanceTimersByTimeAsync(400);
    expect(root.dataset.pose).toBe('lie-sleep');
    expect(root.dataset.outfit).toBe('pajamas');
    expect(root.dataset.sprite).toBe('lie-sleep-pajamas');
    expect(activePose()).toBe('lie-sleep');
    // Only one full sprite is visible and the old pose's layers are gone.
    expect(root.querySelectorAll('image[data-on]')).toHaveLength(1);
    expect(root.querySelector('[data-sprite="stand-beach"]')).toBeNull();

    c.setPose('stand');
    c.setOutfit('chef');
    await vi.advanceTimersByTimeAsync(400);
    expect(root.dataset.sprite).toBe('stand-chef');
  });

  it('marks the playing reaction, ends it within 2.5 s and resolves play()', async () => {
    const c = await mount();
    let done = false;
    void c.play('hop').then(() => (done = true));
    expect(c.element.dataset.reaction).toBe('hop');
    await vi.advanceTimersByTimeAsync(MAX_REACTION_MS);
    expect(done).toBe(true);
    expect(c.element.hasAttribute('data-reaction')).toBe(false);
    expect(c.element.querySelectorAll('.sr-char__fx-item')).toHaveLength(0);
  });

  it('plays every reaction in every pose', async () => {
    const c = await mount();
    for (const pose of POSE_IDS) {
      c.setPose(pose);
      await vi.advanceTimersByTimeAsync(400);
      for (const reaction of REACTION_IDS) {
        const played = c.play(reaction);
        expect(c.element.dataset.reaction, `${pose} ${reaction}`).toBe(reaction);
        await vi.advanceTimersByTimeAsync(MAX_REACTION_MS);
        await expect(played).resolves.toBeUndefined();
        expect(c.element.hasAttribute('data-reaction'), `${pose} ${reaction}`).toBe(false);
      }
    }
  });

  it('a new reaction, a pose change, pausing or destroying interrupts the running one', async () => {
    const c = await mount();
    const resolved: string[] = [];
    void c.play('hug').then(() => resolved.push('hug'));
    void c.play('laugh').then(() => resolved.push('laugh'));
    await vi.advanceTimersByTimeAsync(0);
    expect(resolved).toEqual(['hug']);
    expect(c.element.dataset.reaction).toBe('laugh');

    c.setPose('sleepy');
    await vi.advanceTimersByTimeAsync(0);
    expect(resolved).toEqual(['hug', 'laugh']);
    expect(c.element.hasAttribute('data-reaction')).toBe(false);

    await vi.advanceTimersByTimeAsync(400);
    void c.play('yawn').then(() => resolved.push('yawn'));
    c.setPaused(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(resolved).toEqual(['hug', 'laugh', 'yawn']);
    expect(c.element.hasAttribute('data-paused')).toBe(true);
    // Paused: nothing plays.
    await expect(c.play('wave')).resolves.toBeUndefined();
    expect(c.element.hasAttribute('data-reaction')).toBe(false);

    c.setPaused(false);
    void c.play('giggle').then(() => resolved.push('giggle'));
    c.destroy();
    await vi.advanceTimersByTimeAsync(0);
    expect(resolved).toEqual(['hug', 'laugh', 'yawn', 'giggle']);
    expect(host.contains(c.element)).toBe(false);
    expect(activePose()).toBeNull();
  });

  it('recognises gestures on the hit zones and reports them with the zone', async () => {
    const c = await mount();
    const events: InteractionEvent[] = [];
    const off = c.onInteract((event) => events.push(event));
    const head = zone(c.element, 'head');
    pointer(head, 'pointerdown', 100, 100);
    pointer(window.document.body, 'pointerup', 101, 100);
    await vi.advanceTimersByTimeAsync(100);
    pointer(head, 'pointerdown', 100, 100);
    pointer(window.document.body, 'pointerup', 100, 100);
    await vi.advanceTimersByTimeAsync(1000);

    const body = zone(c.element, 'body');
    pointer(body, 'pointerdown', 150, 200);
    await vi.advanceTimersByTimeAsync(650);
    pointer(body, 'pointerup', 150, 200);

    const feet = zone(c.element, 'feet');
    pointer(feet, 'pointerdown', 150, 300);
    pointer(document.body, 'pointermove', 90, 305);
    pointer(document.body, 'pointerup', 40, 305);

    // A touch outside the zones is not the character's.
    pointer(c.element, 'pointerdown', 10, 10);
    pointer(document.body, 'pointerup', 10, 10);

    expect(events).toEqual([
      { zone: 'head', gesture: 'tap' },
      { zone: 'head', gesture: 'double-tap' },
      { zone: 'body', gesture: 'long-press' },
      { zone: 'feet', gesture: 'swipe-left' },
    ]);

    off();
    pointer(head, 'pointerdown', 100, 100);
    pointer(document.body, 'pointerup', 100, 100);
    expect(events).toHaveLength(4);
  });

  it('reports a shake of the phone', async () => {
    const c = await mount();
    const events: InteractionEvent[] = [];
    c.onInteract((event) => events.push(event));
    for (let i = 0; i < 6; i++) {
      const motion = Object.assign(new Event('devicemotion'), {
        acceleration: { x: i % 2 ? -30 : 30, y: 0, z: 0 },
        accelerationIncludingGravity: null,
      });
      window.dispatchEvent(motion);
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(events).toEqual([{ zone: null, gesture: 'shake' }]);
  });

  it("loops the z's and the pot steam as HTML boxes next to the SVG, at their anchors", async () => {
    const c = await mount('lie-sleep');
    const rig = c.element.closest<HTMLElement>('.sr-char-rig');
    if (!rig) throw new Error('no rig');
    expect(host.children).toHaveLength(1);
    expect(host.firstElementChild).toBe(rig);
    // The body (the SVG's wrapper) carries the idle motion: nothing that loops may sit inside it, as
    // overlays under a scaled box make every frame expensive to draw (QA-016).
    const body = c.element.parentElement;
    expect(body?.className).toBe('sr-char-body');
    expect(body?.parentElement).toBe(rig);
    expect(rig.querySelector('.sr-char-ambient')?.parentElement).toBe(rig);
    const percent = (value: string): number => Number.parseFloat(value);
    const zs = [...rig.querySelectorAll<HTMLElement>('.sr-char-ambient__z')];
    expect(zs).toHaveLength(3);
    // Each z is a 24 × 24 unit box centred on its anchor, in % of the 400 × 600 viewBox.
    const head = baseSprite('lie-sleep', 'pajamas').anchors.headTop;
    expect(percent(zs[0]!.style.left)).toBeCloseTo(((head[0] + 40 - 12) / 400) * 100, 2);
    expect(percent(zs[0]!.style.top)).toBeCloseTo(((head[1] + 8 - 12) / 600) * 100, 2);
    expect(percent(zs[2]!.style.left)).toBeCloseTo(((head[0] + 72 - 12) / 400) * 100, 2);
    expect(percent(zs[0]!.style.width)).toBeCloseTo(6, 2);
    expect(percent(zs[0]!.style.height)).toBeCloseTo(4, 2);
    expect(zs.map((z) => z.style.getPropertyValue('--sr-char-i'))).toEqual(['0', '1', '2']);
    // Nothing loops inside the SVG (an animated SVG child costs a layout on every drawn frame) or
    // inside the moving body.
    const looping = '.sr-char__z, .sr-char__steam, .sr-char-ambient__z, .sr-char-ambient__steam';
    expect(c.element.querySelector(looping)).toBeNull();
    expect(body?.querySelector(looping)).toBeNull();
    expect(rig.querySelector('.sr-char-ambient')?.getAttribute('aria-hidden')).toBe('true');

    c.setPose('cook');
    await vi.advanceTimersByTimeAsync(400);
    expect(rig.querySelectorAll('.sr-char-ambient__z')).toHaveLength(0);
    const steam = [...rig.querySelectorAll<HTMLElement>('.sr-char-ambient__steam')];
    expect(steam).toHaveLength(3);
    expect(body?.querySelector(looping)).toBeNull();
    // A 20 × 60 unit box with the anchor 6 units above the pot, 54 units below the box top.
    const pot = baseSprite('cook', 'chef').anchors.pot;
    if (!pot) throw new Error('no pot anchor');
    expect(percent(steam[1]!.style.left)).toBeCloseTo(((pot[0] - 10) / 400) * 100, 2);
    expect(percent(steam[1]!.style.top)).toBeCloseTo(((pot[1] - 6 - 54) / 600) * 100, 2);

    c.setPose('stand');
    await vi.advanceTimersByTimeAsync(400);
    expect(rig.querySelectorAll('.sr-char-ambient__z, .sr-char-ambient__steam')).toHaveLength(0);
  });

  it('mirrors the pose, the motion setting and the pause on the rig, and removes it on destroy', async () => {
    const c = await mount('sleepy', OUTFITS[0]!.id, true);
    const rig = c.element.closest<HTMLElement>('.sr-char-rig');
    if (!rig) throw new Error('no rig');
    expect(rig.className).toBe('sr-char-rig');
    expect(rig.dataset.motion).toBe('reduced');
    expect(rig.dataset.pose).toBe('sleepy');
    c.setPose('lie-sleep');
    await vi.advanceTimersByTimeAsync(400);
    expect(rig.dataset.pose).toBe('lie-sleep');
    c.setPaused(true);
    expect(rig.hasAttribute('data-paused')).toBe(true);
    // Hidden: the idle overlays are gone until he shows again.
    expect(rig.querySelectorAll('.sr-char-ambient__z')).toHaveLength(0);
    c.setPaused(false);
    expect(rig.hasAttribute('data-paused')).toBe(false);
    expect(rig.querySelectorAll('.sr-char-ambient__z')).toHaveLength(3);
    c.destroy();
    expect(host.children).toHaveLength(0);
  });

  it('builds a wardrobe thumbnail for every outfit', () => {
    for (const { id } of OUTFITS) {
      const thumb = createOutfitThumbnail(id);
      expect(thumb.tagName.toLowerCase()).toBe('svg');
      expect(thumb.querySelector('image')?.getAttribute('href')).toMatch(
        new RegExp(`${id}\\.webp`),
      );
    }
  });

  it('names him and the outfits in the UI language, and stops following it once destroyed', async () => {
    const c = await mount();
    expect(c.element.getAttribute('aria-label')).toBe('Chibi character');
    setLocale('vi');
    expect(c.element.getAttribute('aria-label')).toBe('Nhân vật chibi');
    expect(outfitLabel('suit')).toBe('Vest');
    // The OUTFITS list of the contract keeps the English labels.
    expect(OUTFITS.find(({ id }) => id === 'suit')?.label).toBe('Suit');
    setLocale('en');
    expect(c.element.getAttribute('aria-label')).toBe('Chibi character');
    expect(outfitLabel('suit')).toBe('Suit');
    c.destroy();
    setLocale('vi');
    expect(c.element.getAttribute('aria-label')).toBe('Chibi character');
  });
});

describe('loading (AC9.2: a cold start decodes only the sprite on screen)', () => {
  /** `data-sprite` of every `<image>` the character adds, in order. */
  function recordImages(root: Element): string[] {
    const added: string[] = [];
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && node.tagName.toLowerCase() === 'image') {
            added.push(node.getAttribute('data-sprite') ?? '');
          }
        }
      }
    }).observe(root, { childList: true, subtree: true });
    return added;
  }

  it('loads nothing before the first pose or outfit is set', async () => {
    character = createCharacter(host, { reducedMotion: false });
    await vi.advanceTimersByTimeAsync(2000);
    expect(character.element.querySelectorAll('image')).toHaveLength(0);
  });

  it('shows the sprite first, then loads the rest one image at a time after that frame', async () => {
    const mark = vi.spyOn(performance, 'mark');
    character = createCharacter(host, { reducedMotion: false });
    const added = recordImages(character.element);
    character.setPose('stand');
    character.setOutfit('casual-jacket');
    // In jsdom a layer is ready 200 ms after it is created (no image decoding or load events).
    await vi.advanceTimersByTimeAsync(210);
    expect(character.element.dataset.sprite).toBe('stand-casual-jacket');
    expect(added).toEqual(['stand-casual-jacket']);
    expect(mark).toHaveBeenCalledWith(SHOWN_MARK);

    // After a painted frame and an idle moment: the first patch, and nothing else until it is ready.
    await vi.advanceTimersByTimeAsync(100);
    expect(added).toEqual(['stand-casual-jacket', 'stand-casual-jacket-blink']);
    await vi.advanceTimersByTimeAsync(150);
    expect(added).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(5000);
    expect(added).toEqual([
      'stand-casual-jacket',
      ...warmUpList(baseSprite('stand', 'casual-jacket')).map((sprite) => sprite.id),
    ]);
  });

  it('a pose change stops loading for the old pose', async () => {
    const mark = vi.spyOn(performance, 'mark');
    character = createCharacter(host, { reducedMotion: false });
    const added = recordImages(character.element);
    character.setPose('stand');
    character.setOutfit('casual-jacket');
    await vi.advanceTimersByTimeAsync(320);
    character.setPose('lie-sleep');
    await vi.advanceTimersByTimeAsync(5000);
    expect(added.filter((id) => id.startsWith('stand-')).length).toBeLessThanOrEqual(2);
    expect(
      [...character.element.querySelectorAll('image')].map((image) => image.dataset.sprite),
    ).toEqual(['lie-sleep-pajamas']);
    // Only the first sprite on screen is marked.
    expect(mark.mock.calls.filter(([name]) => name === SHOWN_MARK)).toHaveLength(1);
  });

  /** A fresh copy of the character module, so its once-per-run caches start empty. */
  async function freshModule(): Promise<typeof import('.')> {
    vi.resetModules();
    return import('.');
  }

  /**
   * Records the images the character starts to load (sprites and thumbnails are fetched and decoded
   * through `new Image()`), as files relative to src/assets/character/, in request order.
   */
  function recordRequests(): () => string[] {
    const src = vi.spyOn(HTMLImageElement.prototype, 'src', 'set');
    return () => src.mock.calls.map(([url]) => url.replace(/^.*assets\/character\//, ''));
  }

  const thumbFiles = (outfits: readonly { id: string }[]): string[] =>
    outfits.map(({ id }) => `thumbs/${id}.webp`);

  it('decodes the wardrobe thumbnails last, after the sprite on screen and its hero reactions', async () => {
    const fresh = await freshModule();
    const requested = recordRequests();
    character = fresh.createCharacter(host, { reducedMotion: false });
    character.setPose('stand');
    character.setOutfit('casual-jacket');
    await vi.advanceTimersByTimeAsync(210);
    expect(character.element.dataset.sprite).toBe('stand-casual-jacket');
    expect(requested()).toEqual(['stand-casual-jacket.webp']);

    await vi.advanceTimersByTimeAsync(6000);
    // Patches and glances, then the five hero reactions, then the ten thumbnails in display order.
    expect(requested()).toEqual([
      'stand-casual-jacket.webp',
      ...warmUpList(baseSprite('stand', 'casual-jacket')).map((sprite) => sprite.file),
      ...thumbFiles(fresh.OUTFITS),
    ]);
  });

  it('decodes each thumbnail once per run; a pose change pauses them like the rest', async () => {
    const fresh = await freshModule();
    const requested = recordRequests();
    const thumbs = (): string[] => requested().filter((file) => file.startsWith('thumbs/'));
    character = fresh.createCharacter(host, { reducedMotion: false });
    // Asleep he has no other images, so the thumbnails follow his first frame.
    character.setPose('lie-sleep');
    for (let i = 0; i < 200 && thumbs().length < 3; i++) await vi.advanceTimersByTimeAsync(10);
    expect(thumbs()).toEqual(thumbFiles(fresh.OUTFITS.slice(0, 3)));

    character.setPose('sit-laptop');
    await vi.advanceTimersByTimeAsync(6000);
    const log = requested();
    // Nothing until his new sprite is on screen, then its own images, then the missing thumbnails.
    expect(log.slice(log.indexOf('sit-laptop-pajamas.webp'))).toEqual([
      'sit-laptop-pajamas.webp',
      ...warmUpList(baseSprite('sit-laptop', 'pajamas')).map((sprite) => sprite.file),
      ...thumbFiles(fresh.OUTFITS.slice(3)),
    ]);

    // Later pose and outfit changes do not load them again.
    character.setPose('stand');
    character.setOutfit('beach');
    await vi.advanceTimersByTimeAsync(6000);
    expect(character.element.dataset.sprite).toBe('stand-beach');
    expect(thumbs()).toEqual(thumbFiles(fresh.OUTFITS));
  });
});

describe('reaction scripts', () => {
  const stage = (pose: PoseId, reduced: boolean, ready: boolean): ReactionStage => {
    const sprite = baseSprite(pose, 'casual-jacket');
    return {
      pose,
      reduced,
      anchors: sprite.anchors,
      variantAnchors: (name) => variantOf(sprite, name)?.anchors,
      canShow: (name) => ready && !!variantOf(sprite, name),
      hasPatch: (kind) => patchesOf(sprite).has(kind),
      hand: 1,
    };
  };

  it('last at most 2.5 s and keep their cues inside that time, in every pose', () => {
    for (const pose of POSE_IDS) {
      for (const reduced of [false, true]) {
        for (const ready of [false, true]) {
          for (const reaction of REACTION_IDS) {
            const script = scriptFor(reaction, stage(pose, reduced, ready));
            const label = `${reaction} ${pose} reduced=${reduced} ready=${ready}`;
            expect(script.duration, label).toBeLessThanOrEqual(MAX_REACTION_MS);
            for (const cue of script.fx) {
              const end =
                (cue.timing.delay ?? 0) + cue.timing.duration * (cue.timing.iterations ?? 1);
              expect(end, label).toBeLessThanOrEqual(script.duration);
            }
            if (script.variant)
              expect(script.variant.to, label).toBeLessThanOrEqual(script.duration);
          }
        }
      }
    }
  });

  it('use the drawn hero sprite when it is ready, a generic version otherwise', () => {
    expect(scriptFor('wave', stage('stand', false, true)).variant?.name).toBe('wave');
    expect(scriptFor('wave', stage('stand', false, false)).variant).toBeNull();
    expect(scriptFor('stir-pot', stage('cook', false, true)).flip?.name).toBe('stir');
    expect(scriptFor('type-faster', stage('sit-laptop', false, true)).patches[0]?.kind).toBe(
      'type',
    );
  });

  it('move a quarter as far with reduced motion', () => {
    const lift = (reduced: boolean): number => {
      const frames = scriptFor('hop', stage('stand', reduced, true)).motion ?? [];
      return Math.min(
        ...frames.map((frame) => {
          const match = /translate\([^,]+, (-?[\d.]+)%\)/.exec(String(frame.transform));
          return Number(match?.[1] ?? 0);
        }),
      );
    };
    expect(lift(false)).toBeLessThan(-5);
    expect(lift(true)).toBeCloseTo(lift(false) / 4, 2);
  });
});
