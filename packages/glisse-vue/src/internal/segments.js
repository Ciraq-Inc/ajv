// The framework-free half of glisse's tab bar and segmented control (glisse@1.0.1, MIT, (c) Kelvin Zhang), lifted unchanged.
import {
	createBackdropLens, createLens, createSpring, held, kindOf, quiet, refractSelection, refractsBackdrop, rehearsing,
	understudy, unseen
} from "./engine.js";
const clamp$1 = (value, min, max) => Math.min(max, Math.max(min, value));
const keys = [
	"ArrowLeft",
	"ArrowRight",
	"Home",
	"End"
];
const REST = [
	1024,
	58.9,
	676,
	47.8
];
const UNDER = .5;
const DRAG = [
	2500,
	94,
	576,
	44.2
];
const LENS$2 = {
	strength: .2,
	strengthProperty: "--lg-tab-bend",
	dispersion: 4,
	dispersionProperty: "--lg-tab-dispersion",
	depth: 4,
	dome: 0,
	splay: 1,
	ink: true,
	blur: 3,
	lightLifts: true
};
const SEGMENT_LENS = {
	strength: .3,
	strengthProperty: "--lg-segment-bend",
	dispersion: .1,
	depth: 2.5,
	dome: 0,
	splay: 1,
	lightLifts: true
};
function attach({ bar, glass, thumb, labels, lensed, lens, tint, row }, options, bendsBackdrop, select, ahead = true) {
	const tabs = [...labels.querySelectorAll(".lg-tab")];
	let slot = 0;
	let width = 0;
	let height = 0;
	let inset = 0;
	let padding = 0;
	let growX = 16;
	let growY = 12;
	let active = -1;
	let shown = false;
	let settleFrame = 0;
	let gesture = null;
	const state = {
		x: 0,
		lift: 0
	};
	const refraction = createLens(lens, lensed, options, labels);
	const backdrop = bendsBackdrop && refractsBackdrop() ? createBackdropLens(lens, options) : null;
	let lensing = false;
	const mark = () => bar.toggleAttribute("data-away", active < 0 || Math.abs(state.x - active * slot) > .5);
	const measure = () => {
		const style = getComputedStyle(bar);
		padding = parseFloat(style.paddingLeft) || 0;
		slot = (bar.clientWidth - padding - (parseFloat(style.paddingRight) || 0)) / tabs.length;
		inset = parseFloat(style.getPropertyValue("--lg-thumb-inset")) || 0;
		width = slot - 2 * inset;
		height = lens.offsetHeight;
		growX = parseFloat(style.getPropertyValue("--lg-lens-grow-x")) || 0;
		growY = parseFloat(style.getPropertyValue("--lg-lens-grow-y")) || 0;
	};
	const paint = () => {
		const { x, lift } = state;
		const sx = 1 + growX / width * lift;
		const sy = 1 + growY / height * lift;
		const transform = `translateX(${x}px) scale(${sx}, ${sy})`;
		lens.style.transform = tint.style.transform = transform;
		if (thumb) thumb.style.transform = transform;
		lens.style.setProperty("--lg-lift", String(clamp$1(lift, 0, 1)));
		lens.style.setProperty("--lg-lift-y", String(sy));
		row.style.transform = `scale(${1 / sx}, ${1 / sy}) translate(${-x + (sx - 1) * (inset + width / 2)}px, ${(sy - 1) * (inset + height / 2)}px)`;
		if (!gesture && lift < .01) delete bar.dataset.refracting;
		mark();
		if (lift > .01 !== lensing) {
			lensing = lift > .01;
			bar.toggleAttribute("data-lensing", lensing);
			refraction.setActive(lensing);
		}
		const amount = clamp$1(lift, 0, 1);
		const under = clamp$1((lift - UNDER) / .5, 0, 1);
		lens.style.setProperty("--lg-rest", String(clamp$1(1 - lift / UNDER, 0, 1)));
		lens.style.setProperty("--lg-under", String(under));
		bar.toggleAttribute("data-under", lift > UNDER);
		refraction.update(amount);
		backdrop?.update(under);
	};
	const x = createSpring(0, REST[0], REST[1], (value) => {
		state.x = value;
		paint();
	});
	const lift = createSpring(0, REST[2], REST[3], (value) => {
		state.lift = value;
		paint();
	});
	const move = (target, lifted, instant = false) => {
		const [slideStiffness, slideDamping, liftStiffness, liftDamping] = gesture ? DRAG : REST;
		x.tune(slideStiffness, slideDamping);
		lift.tune(liftStiffness, liftDamping);
		x.set(target, instant);
		lift.set(lifted ? 1 : 0, instant);
	};
	const settle = (instant = false) => {
		mark();
		if (gesture) return;
		const show = active >= 0;
		if (show) delete bar.dataset.hidden;
		else bar.dataset.hidden = "";
		if (show) move(active * slot, false, instant || !shown);
		shown = show;
	};
	const position = (event) => clamp$1(gesture.anchor + (event.clientX - gesture.x) / gesture.scale, 0, slot * (tabs.length - 1));
	const light = (event, box, scale) => {
		const x = (event.clientX - box.left) / scale;
		glass.style.setProperty("--lg-x", `${clamp$1(x / (box.width / scale) * 100, 0, 100)}%`);
		lens.style.setProperty("--lg-x", `${clamp$1((x - padding - inset - state.x) / width * 100, 0, 100)}%`);
	};
	const release = () => {
		const old = gesture;
		gesture = null;
		delete bar.dataset.lifted;
		delete lens.dataset.pressed;
		if (old && bar.hasPointerCapture(old.id)) bar.releasePointerCapture(old.id);
		return old;
	};
	let suppressClick = false;
	const fit = () => {
		measure();
		bar.toggleAttribute("data-light", parseFloat(getComputedStyle(lens).getPropertyValue("--lg-lens-shine")) < 0);
		backdrop?.refit();
	};
	const onPointerDown = (event) => {
		const tab = event.target.closest(".lg-tab");
		if (!event.isPrimary || event.button !== 0 || gesture || !tab) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		cancelAnimationFrame(settleFrame);
		settleFrame = 0;
		fit();
		const box = bar.getBoundingClientRect();
		gesture = {
			id: event.pointerId,
			x: event.clientX,
			anchor: tabs.indexOf(tab) * slot,
			moved: false,
			box,
			scale: bar.offsetWidth && box.width ? box.width / bar.offsetWidth : 1,
			at: performance.now()
		};
		suppressClick = false;
		bar.dataset.lifted = "";
		bar.dataset.refracting = "";
		delete bar.dataset.hidden;
		lens.dataset.pressed = "";
		light(event, box, gesture.scale);
		move(gesture.anchor, true, !shown);
		shown = true;
	};
	const onPointerMove = (event) => {
		if (event.pointerId !== gesture?.id) return;
		if (!gesture.moved && Math.abs(event.clientX - gesture.x) > 6) {
			gesture.moved = true;
			bar.setPointerCapture(event.pointerId);
		}
		if (gesture.moved) move(position(event), true);
		light(event, gesture.box, gesture.scale);
	};
	const onPointerEnd = (event) => {
		if (event.pointerId !== gesture?.id) return;
		if (event.type === "lostpointercapture" && event.target !== bar) return;
		const index = Math.round(position(event) / slot);
		const { moved, box } = release();
		const near = event.clientY >= box.top - 24 && event.clientY <= box.bottom + 24;
		if (event.type === "pointerup" && (moved || near)) {
			suppressClick = true;
			settleFrame = requestAnimationFrame(() => {
				settleFrame = 0;
				settle();
			});
			tabs[index]?.click();
		} else {
			suppressClick = moved;
			settle();
		}
	};
	const onTouchMove = (event) => {
		if (gesture && event.cancelable && held(gesture.at, gesture.moved)) event.preventDefault();
	};
	const onClick = (event) => {
		if (event.isTrusted && suppressClick && event.detail !== 0) {
			suppressClick = false;
			event.preventDefault();
			return;
		}
		const tab = event.target.closest(".lg-tab");
		if (!tab || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const index = tabs.indexOf(tab);
		if (tab instanceof HTMLAnchorElement) {
			active = index;
			settle();
		}
		select(index);
	};
	const onKeyDown = (event) => {
		const tab = event.target.closest(".lg-tab");
		if (!tab || tab instanceof HTMLAnchorElement || !keys.includes(event.key)) return;
		event.preventDefault();
		const current = tabs.indexOf(tab);
		const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
		select(index);
		tabs[index]?.focus();
	};
	const reset = () => {
		cancelAnimationFrame(settleFrame);
		settleFrame = 0;
		release();
		settle(true);
	};
	const onVisibilityChange = () => {
		if (document.hidden) reset();
	};
	const observer = new ResizeObserver(() => {
		measure();
		if (!gesture) settle(true);
	});
	measure();
	bar.dataset.ready = "";
	bar.addEventListener("pointerdown", onPointerDown);
	window.addEventListener("pointermove", onPointerMove);
	window.addEventListener("pointerup", onPointerEnd);
	window.addEventListener("pointercancel", onPointerEnd);
	bar.addEventListener("lostpointercapture", onPointerEnd);
	bar.addEventListener("touchmove", onTouchMove, { passive: false });
	bar.addEventListener("click", onClick, true);
	bar.addEventListener("keydown", onKeyDown);
	document.addEventListener("visibilitychange", onVisibilityChange);
	window.addEventListener("blur", reset);
	observer.observe(bar);
	const ready = ahead ? rehearse$2(bar, options, bendsBackdrop, () => gesture ? -1 : active) : () => {};
	return {
		setActive(index) {
			cancelAnimationFrame(settleFrame);
			settleFrame = 0;
			active = index;
			settle();
		},
		hold(amount) {
			fit();
			bar.dataset.lifted = bar.dataset.refracting = lens.dataset.pressed = "";
			x.set((active + (active ? -amount : amount) / 2) * slot, true);
			lift.set(amount, true);
		},
		destroy() {
			ready();
			cancelAnimationFrame(settleFrame);
			x.stop();
			lift.stop();
			refraction.destroy();
			backdrop?.destroy();
			observer.disconnect();
			for (const key of [
				"ready",
				"hidden",
				"lifted",
				"refracting",
				"lensing",
				"away",
				"light",
				"under"
			]) delete bar.dataset[key];
			bar.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerEnd);
			window.removeEventListener("pointercancel", onPointerEnd);
			bar.removeEventListener("lostpointercapture", onPointerEnd);
			bar.removeEventListener("touchmove", onTouchMove);
			bar.removeEventListener("click", onClick, true);
			bar.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("blur", reset);
		}
	};
}
const STEPS$2 = 20;
/**
* Draws a bar's first lift ahead of its first press, where it can't be seen.
* A browser readies what it draws a lift with on first drawing it, and a
* press waits while it does. So while the page is idle a copy of the bar, all
* but transparent and out of reach, lifts its selection once, a step each
* frame however long the frame takes, and is gone. Returns a function that
* calls it off.
*/
function rehearse$2(bar, options, bendsBackdrop, selected) {
	let copy = null;
	let instance = null;
	let unfit = () => {};
	let frame = 0;
	const end = () => {
		cancelAnimationFrame(frame);
		unfit();
		instance?.destroy();
		copy?.remove();
		instance = copy = null;
	};
	const run = (done) => {
		const index = selected();
		if (quiet() || index < 0 || unseen(bar)) return done();
		copy = understudy(bar);
		const part = (selector) => copy.querySelector(selector);
		unfit = refractSelection(part(".lg-tab-lens"), bendsBackdrop === false);
		instance = attach({
			bar: copy,
			glass: part(".lg-tab-bar-glass"),
			thumb: part(".lg-segmented-thumb"),
			labels: part(".lg-tab-labels"),
			lensed: part(".lg-tab-lensed"),
			lens: part(".lg-tab-lens"),
			tint: part(".lg-tab-tint"),
			row: part(".lg-tab-row")
		}, options, bendsBackdrop, () => {}, false);
		instance.setActive(index);
		let step = 0;
		frame = requestAnimationFrame(function next() {
			if (step === STEPS$2) {
				end();
				return done(true);
			}
			instance.hold(++step / STEPS$2);
			frame = requestAnimationFrame(next);
		});
	};
	return rehearsing(run, end, () => kindOf(bar, bar.querySelector(".lg-tab-lens") ?? bar), bar);
}
export { attach, SEGMENT_LENS, LENS$2 as TAB_LENS };
