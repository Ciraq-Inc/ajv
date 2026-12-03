// The framework-free half of glisse's scroll edges (glisse@1.0.1, MIT, (c) Kelvin Zhang): what a scroll view's content
// does as it passes under a bar. `attachScrollEdges` is the body of glisse's `ScrollEdges` effect.
import { boxUnits, container, svg } from "./engine.js";
/** How far past the edge, in px, until the backdrop under it is as soft as it gets (WebKit). */
const REACH = 24;
/** The blur at the very top, as a standard deviation: this much of the band's depth, and never past the most. */
const PER = .25;
const MOST = 12;
const STAGES = [
	[.15, 1],
	[.34, .8],
	[.6, .6],
	[1, .4]
];
const ramps = /* @__PURE__ */ new Map();
/** `up` is the same turned over, for a band at the foot. */
function ramp(end, up = false) {
	const key = up ? -end : end;
	let url = ramps.get(key);
	if (url === void 0) {
		const canvas = document.createElement("canvas");
		canvas.width = 1;
		canvas.height = 64;
		const context = canvas.getContext("2d");
		if (!context) return "";
		const fade = up ? context.createLinearGradient(0, canvas.height, 0, 0) : context.createLinearGradient(0, 0, 0, canvas.height);
		fade.addColorStop(Math.max(0, end - .4), "#000");
		fade.addColorStop(end, "transparent");
		context.fillStyle = fade;
		context.fillRect(0, 0, 1, canvas.height);
		url = canvas.toDataURL();
		ramps.set(key, url);
	}
	return url;
}
let made = 0;
function soften(id, foot = false) {
	const filter = svg("filter", {
		id,
		x: 0,
		y: 0,
		width: "100%",
		height: "100%",
		"color-interpolation-filters": "sRGB"
	});
	const band = (from, up) => {
		const name = up ? "foot" : "";
		const parts = [];
		const blurs = [];
		const boxed = (kind, attributes) => {
			const part = svg(kind, {
				x: 0,
				y: 0,
				...attributes
			});
			parts.push(part);
			return part;
		};
		let last = "SourceGraphic";
		STAGES.forEach(([, end], at) => {
			const blur = boxed("feGaussianBlur", {
				in: "SourceGraphic",
				stdDeviation: 0,
				result: `${name}blurred${at}`
			});
			blurs.push(blur);
			filter.append(boxed("feImage", {
				href: ramp(end, up),
				preserveAspectRatio: "none",
				result: `${name}ramp${at}`
			}), blur, boxed("feComposite", {
				in: `${name}blurred${at}`,
				in2: `${name}ramp${at}`,
				operator: "in",
				result: `${name}more${at}`
			}), boxed("feComposite", {
				in: last,
				in2: `${name}ramp${at}`,
				operator: "out",
				result: `${name}less${at}`
			}), boxed("feComposite", {
				in: `${name}more${at}`,
				in2: `${name}less${at}`,
				operator: "arithmetic",
				k1: 0,
				k2: 1,
				k3: 1,
				k4: 0,
				result: `${name}soft${at}`
			}));
			last = `${name}soft${at}`;
		});
		filter.append(boxed("feFlood", {
			"flood-color": "#000",
			result: `${name}band`
		}), svg("feComposite", {
			in: from,
			in2: `${name}band`,
			operator: "out",
			result: `${name}sharp`
		}), svg("feComposite", {
			in: last,
			in2: `${name}sharp`,
			operator: "arithmetic",
			k1: 0,
			k2: 1,
			k3: 1,
			k4: 0,
			result: `${name}done`
		}));
		return (depth, width, y) => {
			for (const part of parts) {
				part.setAttribute("y", String(y));
				part.setAttribute("width", String(width));
				part.setAttribute("height", String(depth));
			}
			const most = Math.min(MOST, depth * PER);
			blurs.forEach((blur, at) => blur.setAttribute("stdDeviation", String(Math.round(most * STAGES[at][0] * 100) / 100)));
		};
	};
	const top = band("SourceGraphic", false);
	const bottom = foot ? band("done", true) : void 0;
	return {
		filter,
		fit(depth, width, under = 0, height = 0) {
			top(depth, width, 0);
			bottom?.(under, width, Math.max(0, height - under));
		}
	};
}
/** Wires the edges around `view` (a `.lg-scroll-view` or `.lg-modal-body` element). Returns a function that stops. */
function attachScrollEdges(view, bar = false, foot = false) {
		const element = view;
		const around = element?.parentElement;
		const edge = around?.querySelector(":scope > .lg-scroll-edge");
		const below = foot ? around?.querySelector(":scope > .lg-scroll-edge[data-foot]") : null;
		const scroller = around?.querySelector(":scope > .lg-scroller");
		const length = scroller?.firstElementChild;
		if (!element || !around || !edge || !scroller || !length) return;
		const within = boxUnits() ? void 0 : soften(`lg-scroll-${++made}`, foot);
		if (within) container().append(within.filter);
		let state = "";
		let under = "";
		let over = "";
		let most = 0;
		let by = 1;
		const follow = () => {
			const to = element.scrollTop / by;
			if (Math.abs(scroller.scrollTop - to) >= 1) scroller.scrollTop = to;
		};
		const lead = () => {
			const to = scroller.scrollTop * by;
			if (Math.abs(element.scrollTop - to) > by + .5) element.scrollTop = to;
		};
		const scrolled = () => {
			const top = element.scrollTop;
			const next = within ? String(top >= 1) : String(Math.round(Math.min(1, Math.max(0, top / REACH)) * 100) / 100);
			if (next !== under) {
				under = next;
				if (!within) around.style.setProperty("--lg-edge-top", next);
				if (top >= 1 || !within && top > 0) around.dataset.under = "";
				else delete around.dataset.under;
			}
			if (below && !within) {
				const left = most - top;
				const rest = String(Math.round(Math.min(1, Math.max(0, left / REACH)) * 100) / 100);
				if (rest !== over) {
					over = rest;
					around.style.setProperty("--lg-edge-bottom", rest);
					if (left > 0) around.dataset.over = "";
					else delete around.dataset.over;
				}
			}
			follow();
		};
		const read = () => {
			const scrolls = element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);
			const band = scrolls ? parseFloat(getComputedStyle(edge).height) || 0 : 0;
			const beneath = scrolls && below ? parseFloat(getComputedStyle(below).height) || 0 : 0;
			const width = around.clientWidth;
			const next = scrolls ? `${band} ${beneath} ${width} ${element.scrollHeight} ${element.clientHeight}` : "";
			if (next === state) return;
			state = next;
			if (scrolls) {
				const soften = within ? "filter" : "backdrop";
				if (around.dataset.soften !== soften) around.dataset.soften = soften;
				const gutter = `${scroller.offsetWidth - scroller.clientWidth}px`;
				if (around.style.getPropertyValue("--lg-scroll-gutter") !== gutter) around.style.setProperty("--lg-scroll-gutter", gutter);
				const tall = `${scroller.clientHeight * element.scrollHeight / element.clientHeight}px`;
				if (length.style.height !== tall) length.style.height = tall;
				by = (element.scrollHeight - element.clientHeight) / (scroller.scrollHeight - scroller.clientHeight || 1) || 1;
				most = element.scrollHeight - element.clientHeight;
				over = "";
				scrolled();
			} else delete around.dataset.soften;
			if (!within) return;
			if (band > 0) {
				within.fit(band, width, beneath, around.clientHeight);
				around.style.filter = `url(#${within.filter.id})`;
			} else around.style.removeProperty("filter");
		};
		read();
		scrolled();
		element.addEventListener("scroll", scrolled, { passive: true });
		scroller.addEventListener("scroll", lead, { passive: true });
		const sized = typeof ResizeObserver === "undefined" ? void 0 : new ResizeObserver(read);
		const watch = () => {
			if (!sized) return;
			sized.disconnect();
			sized.observe(element);
			for (const child of element.children) sized.observe(child);
		};
		watch();
		const changed = sized && typeof MutationObserver !== "undefined" ? new MutationObserver(watch) : void 0;
		changed?.observe(element, { childList: true });
		const freed = typeof MutationObserver !== "undefined" ? new MutationObserver(read) : void 0;
		if (around.parentElement) freed?.observe(around.parentElement, {
			attributes: true,
			attributeFilter: ["data-top"]
		});
		return () => {
			element.removeEventListener("scroll", scrolled);
			scroller.removeEventListener("scroll", lead);
			sized?.disconnect();
			changed?.disconnect();
			freed?.disconnect();
			within?.filter.remove();
			around.style.removeProperty("--lg-edge-top");
			around.style.removeProperty("--lg-edge-bottom");
			around.style.removeProperty("--lg-scroll-gutter");
			around.style.removeProperty("filter");
			delete around.dataset.soften;
			delete around.dataset.under;
			delete around.dataset.over;
		};
}
export { attachScrollEdges };
