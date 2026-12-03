// Glisse engine for Vue: the framework-free parts of glisse@1.0.1 (MIT, (c) Kelvin Zhang), lifted unchanged.
// Only the React hooks `useRefraction` and `usePress` became plain functions: `attachRefraction` and `attachPress`.
import styles_default from "./styles.css?inline";
// src/internal/styles.ts
const id = "glisse-styles";
/**
* Adds the stylesheet to the document once. It goes first in <head>, so the
* app's own CSS comes after it and wins ties, as it would if imported after.
*/
function insertStyles(css) {
	if (typeof document === "undefined" || document.getElementById(id)) return;
	const style = document.createElement("style");
	style.id = id;
	style.textContent = css;
	document.head.prepend(style);
}
// src/internal/cx.ts
function cx(...names) {
	return names.filter(Boolean).join(" ");
}
// src/internal/spring.ts
const moving = /* @__PURE__ */ new Set();
let stirred = -Infinity;
/** Whether any spring is in flight: something on the page is moving. */
const springing = () => moving.size > 0 && within(stirred, 250);
/** Whether `since`, a time by the clock, was less than `span` milliseconds ago. A clock set back counts as long ago. */
function within(since, span) {
	const ago = Date.now() - since;
	return ago >= 0 && ago < span;
}
let frame = 0;
let last = 0;
function advance(s, dt) {
	const x = s.value - s.target;
	const v = s.velocity;
	const half = s.damping / 2;
	const discriminant = half * half - s.stiffness;
	if (Math.abs(discriminant) < 1e-4) {
		const decay = Math.exp(-half * dt);
		const b = v + half * x;
		s.value = s.target + decay * (x + b * dt);
		s.velocity = decay * (v - half * b * dt);
	} else if (discriminant > 0) {
		const root = Math.sqrt(discriminant);
		const r1 = -half + root;
		const r2 = -half - root;
		const a = (v - r2 * x) / (r1 - r2);
		const b = x - a;
		s.value = s.target + a * Math.exp(r1 * dt) + b * Math.exp(r2 * dt);
		s.velocity = a * r1 * Math.exp(r1 * dt) + b * r2 * Math.exp(r2 * dt);
	} else {
		const omega = Math.sqrt(-discriminant);
		const decay = Math.exp(-half * dt);
		const cos = Math.cos(omega * dt);
		const sin = Math.sin(omega * dt);
		s.value = s.target + decay * (x * cos + (v + half * x) / omega * sin);
		s.velocity = decay * (v * cos - (half * v + s.stiffness * x) / omega * sin);
	}
}
function tick$2(time) {
	frame = 0;
	stirred = Date.now();
	const dt = Math.min(.1, Math.max(0, (time - last) / 1e3));
	last = time;
	for (const s of moving) {
		advance(s, dt);
		if (Math.abs(s.value - s.target) < 1e-4 && Math.abs(s.velocity) < .001) {
			s.value = s.target;
			s.velocity = 0;
			moving.delete(s);
		}
		s.paint(s.value);
	}
	if (moving.size) frame = requestAnimationFrame(tick$2);
}
function prefersReducedMotion() {
	return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function createSpring(value, stiffness, damping, paint) {
	const s = {
		value,
		target: value,
		velocity: 0,
		stiffness,
		damping,
		paint
	};
	return {
		paint: () => paint(s.value),
		set(target, instant = false, velocity) {
			s.target = target;
			if (velocity !== void 0) s.velocity = velocity;
			if (instant || document.hidden || prefersReducedMotion()) {
				s.value = target;
				s.velocity = 0;
				moving.delete(s);
				paint(target);
				return;
			}
			moving.add(s);
			stirred = Date.now();
			if (!frame) {
				last = Number(document.timeline?.currentTime ?? performance.now());
				frame = requestAnimationFrame(tick$2);
			}
		},
		tune(nextStiffness, nextDamping) {
			s.stiffness = nextStiffness;
			s.damping = nextDamping;
		},
		stop: () => {
			moving.delete(s);
		}
	};
}
// src/internal/svg.ts
const SVG = "http://www.w3.org/2000/svg";
let defs;
function svg(name, attributes) {
	const element = document.createElementNS(SVG, name);
	for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
	return element;
}
/** The page's one hidden `<defs>`, where every filter lives. */
function container() {
	if (defs?.isConnected) return defs;
	const root = svg("svg", {
		width: 0,
		height: 0,
		"aria-hidden": "true"
	});
	root.style.cssText = "position:absolute;pointer-events:none";
	defs = svg("defs", {});
	root.append(defs);
	document.body.append(root);
	return defs;
}
// src/internal/lens.ts
const DARK = {
	angle: 45,
	glow: .4,
	spread: .5,
	glowPower: 1.5,
	edge: .5,
	edgeWidth: 2,
	edgePower: 1.5
};
const LIGHT = {
	angle: 30,
	glow: .4,
	spread: .5,
	glowPower: 2,
	edge: .5,
	edgeWidth: 1.5,
	edgePower: 1
};
const clamp$6 = (value, min, max) => Math.min(max, Math.max(min, value));
const erf = (x) => Math.tanh(1.7724538509 * x);
function distance(x, y, halfWidth, halfHeight, radius) {
	const qx = Math.abs(x) - halfWidth + radius;
	const qy = Math.abs(y) - halfHeight + radius;
	return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}
function arc(sag, half) {
	const radius = (half * half + sag * sag) / (2 * sag);
	let sum = 0;
	for (let i = 0; i <= 200; i++) {
		const x = i / 200 * half;
		const slope = x / Math.sqrt(radius * radius - x * x);
		sum += i === 0 || i === 200 ? slope / 2 : slope;
	}
	const mean = sum / 200;
	return {
		radius,
		scale: mean > 0 ? .5 / mean : 1
	};
}
const slope = (x, { radius, scale }) => {
	const inside = Math.min(x, .999 * radius);
	return inside / Math.sqrt(radius * radius - inside * inside) * scale;
};
const BEZEL = (() => {
	const samples = /* @__PURE__ */ new Float32Array(256);
	let most = 0;
	for (let i = 0; i < samples.length; i++) {
		const t = Math.max(.004, i / (samples.length - 1));
		const surface = (1 - (1 - t) ** 4) ** .25;
		const incident = Math.atan((1 - t) ** 3 / surface ** 3);
		const refracted = Math.asin(Math.sin(incident) / 1.5);
		samples[i] = Math.tan(incident - refracted) * (.6 + surface);
		most = Math.max(most, samples[i]);
	}
	return samples.map((sample) => sample / most);
})();
function bezel(t) {
	const at = clamp$6(t, 0, 1) * (BEZEL.length - 1);
	const lower = Math.floor(at);
	const a = BEZEL[lower];
	return a + (BEZEL[Math.min(lower + 1, BEZEL.length - 1)] - a) * (at - lower);
}
/** The width of the band that bends, in px. */
function depthOf({ width, height }, options) {
	const depth = options.depth * (options.relative ? Math.min(width, height) : 1);
	return options.maxDepth === void 0 ? depth : Math.min(depth, options.maxDepth);
}
function puller(shape, options) {
	const halfWidth = shape.width / 2;
	const halfHeight = shape.height / 2;
	const radius = clamp$6(shape.radius, 0, Math.min(halfWidth, halfHeight));
	const depth = depthOf(shape, options);
	if (options.bezel) {
		const round = clamp$6(Math.max(radius, depth), 0, Math.min(halfWidth, halfHeight));
		return (x, y, pull) => {
			pull.edge = distance(x, y, halfWidth, halfHeight, radius);
			pull.x = pull.y = pull.amount = 0;
			if (pull.edge >= 0 || depth <= 0 || -pull.edge >= depth) return;
			const qx = Math.abs(x) - halfWidth + round;
			const qy = Math.abs(y) - halfHeight + round;
			if (qx > 0 && qy > 0) {
				const length = Math.hypot(qx, qy);
				pull.x = Math.sign(x) * qx / length;
				pull.y = Math.sign(y) * qy / length;
			} else if (qx > qy) pull.x = Math.sign(x);
			else pull.y = Math.sign(y);
			pull.amount = bezel(-pull.edge / depth);
		};
	}
	const dome = options.dome * (options.relative ? Math.min(shape.width, shape.height) : 1);
	const { splay } = options;
	const innerWidth = Math.max(0, halfWidth - depth);
	const innerHeight = Math.max(0, halfHeight - depth);
	const innerRadius = clamp$6(radius, 0, Math.min(innerWidth, innerHeight));
	const ramp = depth > 0 ? 1 / (depth * Math.SQRT2) : 1e6;
	const sag = Math.max(.01, Math.min(dome, Math.min(halfWidth, halfHeight) - 1));
	const across = dome > 0 ? arc(sag, halfWidth) : null;
	const down = dome > 0 ? arc(sag, halfHeight) : null;
	const reach = .5 * Math.min(halfWidth, halfHeight);
	return (x, y, pull) => {
		pull.edge = distance(x, y, halfWidth, halfHeight, radius);
		pull.x = pull.y = pull.amount = 0;
		if (pull.edge >= 0) return;
		const ax = Math.abs(x);
		const ay = Math.abs(y);
		let dx = across ? Math.sign(x) * slope(ax, across) : clamp$6(x / halfWidth, -1, 1);
		let dy = down ? Math.sign(y) * slope(ay, down) : clamp$6(y / halfHeight, -1, 1);
		if (splay < 1 && reach > 0) {
			const keepX = Math.max(0, 1 - (halfHeight - ay) / reach) * (1 - splay);
			const keepY = Math.max(0, 1 - (halfWidth - ax) / reach) * (1 - splay);
			if (keepX > .001 || keepY > .001) {
				const before = Math.hypot(dx, dy);
				dx *= 1 - keepX;
				dy *= 1 - keepY;
				const after = Math.hypot(dx, dy);
				if (after > .001) {
					dx *= before / after;
					dy *= before / after;
				}
			}
		}
		pull.x = dx;
		pull.y = dy;
		pull.amount = .5 * (1 + erf(distance(x, y, innerWidth, innerHeight, innerRadius) * ramp));
	};
}
const bends = ({ edge, amount }) => Math.min(1, amount * 20, -edge);
/**
* Draws a lens's map, after Aave's: within a band about `depth` wide around
* the rim, each point shows content from further in, by the slope of a
* shallow dome there (or as a bezel bends, see `LensOptions.bezel`), and the
* rest is left as it is. The light is a glow along the light's axis and a
* thin lit edge. Its alpha fades out where the bend does, so the middle
* shows the content exactly: a displacement map can't hold "none" exactly in
* a byte, and WebKit, which stretches the map across a long box, would
* otherwise shift the middle by a pixel.
*/
function lensMap(shape, options, light, density) {
	const { width, height } = shape;
	const halfWidth = width / 2;
	const halfHeight = height / 2;
	const columns = Math.max(1, Math.round(width * density));
	const rows = Math.max(1, Math.round(height * density));
	const pullAcross = new Uint8ClampedArray(columns * rows * 4);
	const pullDown = new Uint8ClampedArray(columns * rows * 4);
	const caught = new Uint8ClampedArray(columns * rows * 4);
	const shapeMask = new Uint8ClampedArray(columns * rows * 4);
	const grey = (data, i, value, alpha = 255) => {
		data[i] = data[i + 1] = data[i + 2] = value;
		data[i + 3] = alpha;
	};
	const pullAt = puller(shape, options);
	const pull = {
		edge: 0,
		x: 0,
		y: 0,
		amount: 0
	};
	const cos = Math.cos(light.angle * Math.PI / 180);
	const sin = Math.sin(light.angle * Math.PI / 180);
	const glowStart = (1 - light.spread) * Math.SQRT2;
	const glowRange = light.spread * Math.SQRT2;
	for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
		const i = (row * columns + column) * 4;
		const x = (column + .5) / columns * width - halfWidth;
		const y = (row + .5) / rows * height - halfHeight;
		pullAt(x, y, pull);
		const { edge, amount: falloff } = pull;
		const inside = Math.round(255 * clamp$6(-edge, 0, 1));
		if (edge >= 0) {
			grey(shapeMask, i, 0, inside);
			grey(pullAcross, i, 128);
			grey(pullDown, i, 128);
			grey(caught, i, 128, 0);
			continue;
		}
		grey(shapeMask, i, Math.round(255 * falloff), inside);
		grey(pullAcross, i, Math.round((.5 - .5 * pull.x * falloff) * 255));
		grey(pullDown, i, Math.round((.5 - .5 * pull.y * falloff) * 255));
		const facing = Math.abs(clamp$6(x / halfWidth, -1, 1) * cos + clamp$6(y / halfHeight, -1, 1) * sin);
		const glow = glowRange > .001 ? light.glow * clamp$6((facing - glowStart) / glowRange, 0, 1) ** light.glowPower * falloff : 0;
		const rim = light.edge * Math.max(0, 1 + edge / light.edgeWidth) * facing ** light.edgePower;
		const amount = Math.min(1, glow + rim);
		grey(caught, i, Math.round(127 * amount + 128), Math.round(255 * bends(pull)));
	}
	return {
		columns,
		rows,
		across: pullAcross,
		down: pullDown,
		light: caught,
		shape: shapeMask
	};
}
/**
* A lens's pull as numbers, for drawing the lens rather than filtering with
* it (see drawn.ts): four to each device pixel, the pull across and down
* (each from -1 to 1, as the map's greys are from 0 to 255), how far the
* lens bends there at all, and how far inside the lens's shape it is, both
* from 0 to 1 as the map's alphas are.
*/
function lensField(shape, options, density) {
	const { width, height } = shape;
	const columns = Math.max(1, Math.round(width * density));
	const rows = Math.max(1, Math.round(height * density));
	const data = new Float32Array(columns * rows * 4);
	const pullAt = puller(shape, options);
	const pull = {
		edge: 0,
		x: 0,
		y: 0,
		amount: 0
	};
	for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
		pullAt((column + .5) / columns * width - width / 2, (row + .5) / rows * height - height / 2, pull);
		if (pull.edge >= 0) continue;
		const i = (row * columns + column) * 4;
		data[i] = pull.x * pull.amount;
		data[i + 1] = pull.y * pull.amount;
		data[i + 2] = Math.max(0, bends(pull));
		data[i + 3] = clamp$6(-pull.edge, 0, 1);
	}
	return {
		columns,
		rows,
		data
	};
}
const encoded = /* @__PURE__ */ new Map();
function encode(key, draw) {
	const cached = encoded.get(key);
	if (cached) return cached;
	const map = draw();
	const canvas = document.createElement("canvas");
	canvas.width = map.columns;
	canvas.height = map.rows;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) return null;
	const image = context.createImageData(map.columns, map.rows);
	const png = (data) => {
		image.data.set(data);
		context.putImageData(image, 0, 0);
		return canvas.toDataURL();
	};
	const result = {
		across: png(map.across),
		down: png(map.down),
		light: png(map.light),
		shape: png(map.shape)
	};
	encoded.set(key, result);
	return result;
}
/** WebKit needs filters in bounding-box units. */
const boxUnits = () => /AppleWebKit\//.test(navigator.userAgent) && !/Chrom(?:e|ium)\//.test(navigator.userAgent);
const CHANNELS = [
	"1 0 0 0 0  0 0 0 0 0  0 0 0 0 0",
	"0 0 0 0 0  0 1 0 0 0  0 0 0 0 0",
	"0 0 0 0 0  0 0 0 0 0  0 0 1 0 0"
];
const matrix = (input, values, result) => svg("feColorMatrix", {
	in: input,
	type: "matrix",
	values,
	result
});
const sum = (a, b, k2, k3, result) => svg("feComposite", {
	in: a,
	in2: b,
	operator: "arithmetic",
	k2,
	k3,
	result
});
function spread(k) {
	return [
		...CHANNELS.map((channel, i) => matrix(`ray-${k}-${i}`, `${channel}  0 0 0 0.3333 0`, `light-${k}-${i}`)),
		sum(`light-${k}-0`, `light-${k}-1`, 1, 1, `light-${k}-01`),
		sum(`light-${k}-01`, `light-${k}-2`, 1, 1, `spread-${k}`),
		matrix(`spread-${k}`, "3 0 0 0 0  0 3 0 0 0  0 0 3 0 0  0 0 0 1 0", `bent-${k}`)
	];
}
function inked(k, page) {
	const white = page === "light" ? 1 : 0;
	const steps = [];
	const own = (i) => [
		0,
		1,
		2
	].map((r) => r === i ? `${[
		0,
		1,
		2
	].map((c) => c === i ? white ? -1 : 1 : 0).join(" ")} 0 ${white}` : "0 0 0 0 0").join("  ") + "  0 0 0 1 0";
	CHANNELS.forEach((_, i) => {
		const ray = `ray-${k}-${i}`;
		steps.push(matrix(ray, "0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1", `cover-${k}-${i}`), matrix(ray, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", `covers-${k}-${i}`), matrix(ray, own(i), `inks-${k}-${i}`));
	});
	steps.push(svg("feBlend", {
		in: `cover-${k}-0`,
		in2: `cover-${k}-1`,
		mode: "lighten",
		result: `most-${k}-01`
	}), svg("feBlend", {
		in: `most-${k}-01`,
		in2: `cover-${k}-2`,
		mode: "lighten",
		result: `most-${k}`
	}), matrix(`most-${k}`, `0 0 0 0 ${white}  0 0 0 0 ${white}  0 0 0 0 ${white}  1 0 0 0 0`, `inked-${k}`));
	let at = `inked-${k}`;
	CHANNELS.forEach((_, i) => {
		const [gain, loss] = white ? [`covers-${k}-${i}`, `inks-${k}-${i}`] : [`inks-${k}-${i}`, `covers-${k}-${i}`];
		steps.push(sum(at, gain, i === 0 ? .5 : 1, .5, `inked-${k}-${i}a`), sum(`inked-${k}-${i}a`, loss, 1, -.5, `inked-${k}-${i}b`));
		at = `inked-${k}-${i}b`;
	});
	const double = svg("feComponentTransfer", {
		in: at,
		result: `bent-${k}`
	});
	double.append(svg("feFuncA", {
		type: "linear",
		slope: 2,
		intercept: 0
	}));
	steps.push(double);
	return steps;
}
function graph(lenses, box, standIn) {
	const unit = box ? "objectBoundingBox" : "userSpaceOnUse";
	const filter = svg("filter", {
		filterUnits: unit,
		primitiveUnits: unit,
		"color-interpolation-filters": "sRGB"
	});
	if (box) for (const [key, value] of Object.entries({
		x: 0,
		y: 0,
		width: 1,
		height: 1
	})) filter.setAttribute(key, String(value));
	const single = lenses.length === 1;
	const parts = lenses.map(({ maps, shine, blur, ink }, k) => {
		const merged = (name) => single ? name : `${name}-${k}`;
		const image = (href, result) => svg("feImage", {
			href,
			preserveAspectRatio: "none",
			result
		});
		const boxed = [
			image(maps.across, `across-${k}`),
			image(maps.down, `down-${k}`),
			image(maps.light, merged("raw")),
			svg("feFlood", {
				"flood-color": "rgb(128, 128, 128)",
				result: `neutral-${k}`
			})
		];
		if (standIn) boxed.push(image(maps.shape, merged("shape")));
		filter.append(...boxed);
		for (const pull of ["across", "down"]) {
			const half = svg("feComponentTransfer", {
				in: `${pull}-grey-${k}`,
				result: `${pull}-pull-${k}`
			});
			half.append(svg("feFuncA", {
				type: "linear",
				slope: 0,
				intercept: .5
			}));
			filter.append(svg("feComposite", {
				in: `${pull}-${k}`,
				in2: `neutral-${k}`,
				operator: "over",
				result: `${pull}-grey-${k}`
			}), half);
		}
		const rays = CHANNELS.map((_, i) => {
			const across = svg("feDisplacementMap", {
				in: "SourceGraphic",
				in2: `across-pull-${k}`,
				xChannelSelector: "R",
				yChannelSelector: "A",
				result: `across-${k}-${i}`
			});
			const down = svg("feDisplacementMap", {
				in: `across-${k}-${i}`,
				in2: `down-pull-${k}`,
				xChannelSelector: "A",
				yChannelSelector: "R",
				result: `ray-${k}-${i}`
			});
			boxed.push(across);
			filter.append(across, down);
			return [across, down];
		});
		filter.append(...ink ? inked(k, ink) : spread(k));
		let soften;
		if (blur) {
			soften = svg("feGaussianBlur", {
				in: `bent-${k}`,
				result: `soft-${k}`
			});
			const weight = image(maps.shape, `weight-${k}`);
			boxed.push(weight);
			filter.append(weight, svg("feColorMatrix", {
				in: `weight-${k}`,
				type: "matrix",
				values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0",
				result: `bends-${k}`
			}), soften, svg("feComposite", {
				in: `soft-${k}`,
				in2: `bends-${k}`,
				operator: "in",
				result: `soft-in-${k}`
			}), svg("feComposite", {
				in: `bent-${k}`,
				in2: `bends-${k}`,
				operator: "out",
				result: `sharp-${k}`
			}), svg("feComposite", {
				in: `soft-in-${k}`,
				in2: `sharp-${k}`,
				operator: "arithmetic",
				k2: 1,
				k3: 1,
				result: `softened-${k}`
			}));
		}
		const bent = blur ? `softened-${k}` : `bent-${k}`;
		let lit = bent;
		let light;
		if (shine > 0) {
			const white = `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 ${-128 / 255}`;
			const add = svg("feComposite", {
				in: `glint-${k}`,
				in2: bent,
				operator: "arithmetic",
				k2: shine,
				k3: 1,
				result: `lit-${k}`
			});
			filter.append(svg("feColorMatrix", {
				in: merged("raw"),
				type: "matrix",
				values: white,
				result: `glint-${k}`
			}), add);
			light = (share) => add.setAttribute("k2", String(shine * share));
			lit = `lit-${k}`;
		} else if (shine < 0) {
			const values = (by) => {
				const row = `0 0 ${by} 0 ${1 - 128 * by / 255}`;
				return `${row}  ${row}  ${row}  0 0 0 0 1`;
			};
			const shade = svg("feColorMatrix", {
				in: merged("raw"),
				type: "matrix",
				values: values(shine),
				result: `shade-${k}`
			});
			filter.append(shade, svg("feComposite", {
				in: `shade-${k}`,
				in2: bent,
				operator: "arithmetic",
				k1: 1,
				result: `lit-${k}`
			}));
			light = (share) => shade.setAttribute("values", values(shine * share));
			lit = `lit-${k}`;
		}
		filter.append(svg("feComposite", {
			in: lit,
			in2: merged("raw"),
			operator: "in",
			result: merged("inside")
		}));
		return {
			boxed,
			rays,
			soften,
			light
		};
	});
	if (!single) for (const name of [
		"raw",
		"inside",
		...standIn ? ["shape"] : []
	]) {
		const merge = svg("feMerge", { result: name });
		lenses.forEach((_, k) => merge.append(svg("feMergeNode", { in: `${name}-${k}` })));
		filter.append(merge);
	}
	filter.append(svg("feComposite", {
		in: "SourceGraphic",
		in2: "raw",
		operator: "out",
		result: "outside"
	}), svg("feComposite", {
		in: "inside",
		in2: "outside",
		operator: "arithmetic",
		k2: 1,
		k3: 1,
		result: "seen"
	}));
	if (standIn) filter.append(svg("feComposite", {
		in: "seen",
		in2: "shape",
		operator: "in"
	}));
	return {
		filter,
		parts
	};
}
function place$1(graph, placed, across, down, box) {
	if (!box) for (const [key, value] of Object.entries({
		x: 0,
		y: 0,
		width: across,
		height: down
	})) graph.filter.setAttribute(key, String(value));
	placed.forEach((lens, k) => {
		const part = graph.parts[k];
		const spectrum = [
			1 + .2 * lens.dispersion,
			1 + .1 * lens.dispersion,
			1
		];
		part.rays.forEach(([pullAcross, pullDown], i) => {
			pullAcross.setAttribute("scale", String((box ? lens.reach / across : lens.reach) * spectrum[i]));
			pullDown.setAttribute("scale", String((box ? lens.reach / down : lens.reach) * spectrum[i]));
		});
		const blur = Math.max(lens.blur, .01);
		part.soften?.setAttribute("stdDeviation", box ? `${blur / across} ${blur / down}` : String(blur));
		part.light?.(lens.light ?? 1);
		const rect = box ? {
			x: lens.x / across,
			y: lens.y / down,
			width: lens.width / across,
			height: lens.height / down
		} : {
			x: lens.x,
			y: lens.y,
			width: lens.width,
			height: lens.height
		};
		for (const element of part.boxed) for (const [key, value] of Object.entries(rect)) element.setAttribute(key, String(value));
	});
}
/** The glass's size and corner radius, in px, or null while it has no size. */
function shapeOf(glass, style = getComputedStyle(glass)) {
	const width = glass.offsetWidth;
	const height = glass.offsetHeight;
	if (!width || !height) return null;
	const corner = style.borderTopLeftRadius;
	return {
		width,
		height,
		radius: Math.min(width / 2, height / 2, corner.endsWith("%") ? Math.min(width, height) * parseFloat(corner) / 100 : parseFloat(corner) || 0)
	};
}
/** What a lens reads off its glass: how far it reaches, in px, and how far its colours split. */
function tuning(style, shape, options) {
	const page = parseFloat(style.getPropertyValue("--lg-lens-shine")) || 0;
	const tuned = options.strengthProperty ? parseFloat(style.getPropertyValue(options.strengthProperty)) : NaN;
	const own = page > 0 ? options.darkStrength ?? options.strength : options.strength;
	const strength = Number.isFinite(tuned) ? tuned : own;
	const split = options.dispersionProperty ? parseFloat(style.getPropertyValue(options.dispersionProperty)) : NaN;
	const dispersion = Number.isFinite(split) ? Math.max(0, split) : options.dispersion;
	return {
		reach: strength * (options.bezel ? depthOf(shape, options) : Math.min(shape.width, shape.height)),
		dispersion,
		page
	};
}
function fit(glass, options, sized = glass) {
	const style = getComputedStyle(glass);
	const shape = sized === glass ? shapeOf(glass, style) : shapeOf(sized);
	if (!shape) return null;
	const { width, height, radius } = shape;
	const { reach, dispersion, page } = tuning(style, shape, options);
	const shine = options.paintsLight ? 0 : options.shine === void 0 ? page : Math.sign(page) * options.shine;
	const density = Math.min(devicePixelRatio || 1, 2);
	const theme = page < 0 && !options.paintsLight ? LIGHT : DARK;
	const light = options.edgeWidth === void 0 ? theme : {
		...theme,
		edgeWidth: options.edgeWidth
	};
	const key = [
		width,
		height,
		radius,
		density,
		JSON.stringify(light),
		JSON.stringify(options)
	].join("|");
	const maps = encode(key, () => lensMap(shape, options, light, density));
	const blur = options.blur ?? 0;
	const ink = options.ink ? page < 0 ? "light" : "dark" : void 0;
	return maps ? {
		maps,
		key: `${key}|${shine}|${ink}`,
		shine,
		ink,
		blur,
		reach,
		dispersion,
		width,
		height
	} : null;
}
const surfaces = /* @__PURE__ */ new Map();
let made$2 = 0;
function render(surface) {
	const { content } = surface;
	const from = content.getBoundingClientRect();
	const across = content.offsetWidth ?? (content.clientWidth || from.width);
	const down = content.offsetHeight ?? (content.clientHeight || from.height);
	const shown = [];
	if (across && down) {
		const unit = from.width / across || 1;
		for (const member of surface.members) {
			const at = member.glass.getBoundingClientRect();
			if (!member.fit || !at.width || !at.height) continue;
			const width = at.width / unit;
			const height = at.height / unit;
			const reach = member.fit.reach * (Math.min(width, height) / Math.min(member.fit.width, member.fit.height)) * member.amount;
			const { dispersion } = member.fit;
			const blur = member.fit.blur * member.amount;
			const light = member.options.lightLifts ? member.amount : 1;
			member.placed = {
				x: (at.left - from.left) / unit,
				y: (at.top - from.top) / unit,
				width,
				height,
				reach,
				dispersion,
				blur,
				light
			};
			shown.push(member);
		}
	}
	if (!shown.length) {
		surface.placed = "";
		content.style.removeProperty("filter");
		if (surface.standIn) content.style.removeProperty("visibility");
		surface.standIn = false;
		return;
	}
	const box = boxUnits();
	const standIn = shown.some((member) => member.replaces);
	surface.standIn = standIn;
	const structure = shown.map((member) => member.fit.key).join("\n") + (standIn ? "\nstand-in" : "");
	if (structure !== surface.built || !surface.graph) {
		surface.graph?.filter.remove();
		surface.graph = graph(shown.map((member) => member.fit), box, standIn);
		container().append(surface.graph.filter);
		surface.built = structure;
		surface.placed = "";
	}
	const placed = shown.map((member) => member.placed);
	const next = [
		across,
		down,
		...placed.flatMap(({ x, y, width, height, reach, dispersion, blur, light = 1 }) => [
			x,
			y,
			width,
			height,
			reach,
			dispersion,
			blur,
			light
		])
	].map((value) => value.toFixed(2)).join(" ");
	if (next === surface.placed) return;
	surface.placed = next;
	place$1(surface.graph, placed, across, down, box);
	surface.graph.filter.id = `${surface.name}-${++surface.version}`;
	content.style.filter = `url("#${surface.graph.filter.id}")`;
	for (const member of shown) {
		if (!member.replaces) continue;
		content.style.visibility = "visible";
		const { x, y, width, height } = member.placed;
		const behind = member.replaces.getBoundingClientRect();
		const unit = from.width / across || 1;
		mask(member.replaces, {
			image: `url("${member.fit.maps.shape}"), linear-gradient(#000, #000)`,
			position: `${x + (from.left - behind.left) / unit}px ${y + (from.top - behind.top) / unit}px, 0 0`,
			size: `${width}px ${height}px, 100% 100%`
		});
	}
}
/** Calls back once the page has a moment to spare; the function returned calls that off. */
function whenIdle(callback) {
	if ("requestIdleCallback" in window) {
		const handle = requestIdleCallback(callback, { timeout: 500 });
		return () => cancelIdleCallback(handle);
	}
	const handle = setTimeout(callback, 50);
	return () => clearTimeout(handle);
}
let touched = -Infinity;
let held$1 = false;
let listening = false;
const pressing = /* @__PURE__ */ new Set();
const releasing = /* @__PURE__ */ new Set();
const touch = () => {
	touched = Date.now();
};
const listen$1 = () => {
	if (listening) return;
	listening = true;
	const options = {
		capture: true,
		passive: true
	};
	for (const type of [
		"pointerdown",
		"pointerup",
		"keydown"
	]) window.addEventListener(type, touch, options);
	window.addEventListener("pointerdown", () => {
		held$1 = true;
		for (const pressed of [...pressing]) pressed();
	}, options);
	const release = () => {
		if (!held$1) return;
		held$1 = false;
		for (const released of [...releasing]) released();
	};
	for (const type of [
		"pointerup",
		"pointercancel",
		"blur"
	]) window.addEventListener(type, release, options);
	window.addEventListener("pointermove", (event) => {
		if (event.buttons) {
			held$1 = true;
			touch();
		} else release();
	}, options);
};
/** Calls back whenever a press begins anywhere on the page; the function returned stops that. */
function onPress(callback) {
	listen$1();
	pressing.add(callback);
	return () => void pressing.delete(callback);
}
const CALM = 600;
const PATIENCE = 4e3;
/**
* `whenIdle`, once the page has been left alone and nothing on it is moving.
* A control that comes into the page as part of something happening, as
* inside a sheet that's opening, would otherwise rehearse in the middle of
* it: a browser calls the gaps between an animation's frames idle.
*/
function whenCalm(callback) {
	listen$1();
	let since = Date.now();
	let cancel = () => {};
	let timer = 0;
	const check = () => {
		if (held$1) {
			const released = () => {
				releasing.delete(released);
				since = Date.now();
				check();
			};
			releasing.add(released);
			cancel = () => void releasing.delete(released);
			return;
		}
		if ((within(touched, CALM) || springing()) && within(since, PATIENCE)) {
			timer = window.setTimeout(check, 100);
			return;
		}
		cancel = whenIdle(callback);
	};
	check();
	return () => {
		clearTimeout(timer);
		cancel();
	};
}
/** `whenIdle`, on a page that's shown: a hidden page gets no frames, so there it waits until it is. */
function whenShown(callback) {
	let cancel = () => {};
	const start = () => {
		if (document.hidden) return;
		document.removeEventListener("visibilitychange", start);
		cancel = whenIdle(callback);
	};
	document.addEventListener("visibilitychange", start);
	start();
	return () => {
		document.removeEventListener("visibilitychange", start);
		cancel();
	};
}
/** Whether nothing should be drawn ahead: on a page that isn't shown, where frames don't come, or for someone who's asked for less to move or less transparency. */
const quiet = () => document.hidden || matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (prefers-reduced-motion: reduce)").matches;
/** Whether `control` isn't laid out, so has no first lift to draw ahead: off the page, undisplayed, or where nothing is drawn at all, as under a test's DOM. */
const unseen = (control) => !control.getClientRects().length;
/**
* The style that lays a copy of a control over it, all but transparent and
* out of reach: where a first lift is drawn ahead of the first press, with
* what the control itself will be drawn with.
*/
const over = (control) => {
	const style = getComputedStyle(control);
	const edge = (side) => parseFloat(style[`border${side}Width`]) || 0;
	return `position:absolute;inset:${-edge("Top")}px auto auto ${-edge("Left")}px;box-sizing:border-box;width:calc(100% + ${edge("Left") + edge("Right")}px);height:calc(100% + ${edge("Top") + edge("Bottom")}px);margin:0;opacity:0.01;pointer-events:none`;
};
/**
* A copy of a control laid over it (see `over`), for a first lift to be
* drawn on ahead of the first press: inside the control, so that nothing
* around it gains a sibling; out of reach of pointer, keyboard and screen
* reader; and nameless and roleless, so that a page that looks controls up,
* or sends a form, finds only the real one.
*/
const HOOKS = [
	"data-testid",
	"data-test-id",
	"data-test",
	"data-cy",
	"data-qa"
];
function understudy(control) {
	const copy = control.cloneNode(true);
	for (const named of [copy, ...copy.querySelectorAll("*")]) for (const name of [
		"id",
		"role",
		"name",
		...HOOKS
	]) named.removeAttribute(name);
	copy.inert = true;
	copy.setAttribute("aria-hidden", "true");
	copy.style.cssText += `;${over(control)}`;
	control.append(copy);
	return copy;
}
/**
* A browser readies what a lifted control is drawn with only as it's first
* drawn, which holds the first lift up by a few frames. So while the page is
* idle, `lift` is called with a fiftieth of a lift, too little to see, and
* four frames on with none, unless the control is `held` by then. The
* function returned calls it off.
*/
function liftAhead(lift, held) {
	let frames = 0;
	const cancel = whenShown(() => {
		if (held() || quiet()) return;
		frames = 4;
		lift(.02);
		const next = () => {
			if (!frames) return;
			if (--frames) return void requestAnimationFrame(next);
			if (!held()) lift(0);
		};
		requestAnimationFrame(next);
	});
	return () => {
		cancel();
		frames = 0;
	};
}
const MASKING = [
	"image",
	"position",
	"size",
	"repeat",
	"composite"
];
function mask(element, layers) {
	for (const part of MASKING) {
		element.style.removeProperty(`-webkit-mask-${part}`);
		element.style.removeProperty(`mask-${part}`);
	}
	if (!layers) return;
	const values = {
		...layers,
		repeat: "no-repeat",
		composite: "exclude"
	};
	for (const part of MASKING) {
		element.style.setProperty(`-webkit-mask-${part}`, part === "composite" ? "xor" : values[part]);
		element.style.setProperty(`mask-${part}`, values[part]);
	}
}
/**
* Makes `glass` a lens over `content`, which must have room for the whole
* lens. Given `replaces`, the content is a stand-in for it under the glass:
* the content is shown only within the lens (keep it hidden otherwise), and
* `replaces` is hidden there. Unless the glass paints its own light, the
* glass's `--lg-lens-shine` sets the light on its rim: above 0 it brightens,
* below 0 it darkens, as on a light page. Both it and the strength property
* are read each time the lens becomes active or is refitted.
*/
function createLens(glass, content, options, replaces) {
	let surface = surfaces.get(content);
	if (!surface) {
		surface = {
			content,
			lenses: 0,
			members: [],
			name: `glisse-lens-${made$2++}`,
			standIn: false,
			built: "",
			placed: "",
			version: 0
		};
		surfaces.set(content, surface);
	}
	const shared = surface;
	shared.lenses++;
	const member = {
		glass,
		options,
		replaces,
		amount: 1
	};
	let active = false;
	const prepare = () => {
		member.fit = fit(glass, options) ?? void 0;
	};
	const lens = {
		setActive(next) {
			if (next === active) return;
			active = next;
			if (active) {
				shared.members.push(member);
				prepare();
			} else {
				shared.members.splice(shared.members.indexOf(member), 1);
				if (replaces) mask(replaces);
			}
			render(shared);
		},
		update(amount) {
			if (amount !== void 0) member.amount = clamp$6(amount, 0, 1);
			if (active) render(shared);
		},
		refit() {
			if (!active) return;
			prepare();
			render(shared);
		},
		destroy() {
			lens.setActive(false);
			if (--shared.lenses > 0) return;
			shared.graph?.filter.remove();
			surfaces.delete(content);
		}
	};
	return lens;
}
/**
* Bends the glass's backdrop with the same lens, unlit, as the glass bends
* content of its own: a filter of its own, set as `--lg-filter` for its
* `backdrop-filter`, rescaled as its bend grows. Its maps are those of the
* glass's other lenses with the same options, so cost nothing more.
*/
function createBackdropLens(glass, options) {
	const name = `glisse-bend-${made$2++}`;
	let fitted = null;
	let built = null;
	let key = "";
	let amount = 0;
	let version = 0;
	const draw = () => {
		if (!fitted || !built) return;
		const { width, height, dispersion, blur } = fitted;
		const reach = fitted.reach * amount;
		place$1(built, [{
			x: 0,
			y: 0,
			width,
			height,
			reach,
			dispersion,
			blur: blur * amount
		}], width, height, false);
		built.filter.id = `${name}-${++version}`;
		glass.style.setProperty("--lg-filter", `url("#${built.filter.id}")`);
	};
	return {
		update(next) {
			next = Math.round(clamp$6(next, 0, 1) * 20) / 20;
			if (next === amount) return;
			amount = next;
			draw();
		},
		refit() {
			fitted = fit(glass, options);
			if (!fitted) return;
			if (fitted.key !== key) {
				built?.filter.remove();
				built = graph([{
					maps: fitted.maps,
					shine: 0,
					blur: fitted.blur
				}], false, false);
				container().append(built.filter);
				key = fitted.key;
			}
			draw();
		},
		destroy() {
			built?.filter.remove();
			built = null;
			glass.style.removeProperty("--lg-filter");
		}
	};
}
const backdrops = /* @__PURE__ */ new Map();
/**
* Fits glass that bends its own backdrop, as only Chromium can: a lens's
* filter drawn for the glass's box, set as `--lg-filter` for its
* `backdrop-filter`.
*/
function fitBackdropLens(glass, options, sized = glass) {
	const fitted = fit(glass, options, sized);
	if (!fitted) return;
	const { maps, key, shine, reach, dispersion, width, height } = fitted;
	const id = `${key}|${reach}|${dispersion}`;
	let name = backdrops.get(id);
	if (!name) {
		const built = graph([{
			maps,
			shine
		}], false, false);
		place$1(built, [{
			x: 0,
			y: 0,
			width,
			height,
			reach,
			dispersion,
			blur: 0
		}], width, height, false);
		name = `glisse-backdrop-${backdrops.size}`;
		built.filter.id = name;
		container().append(built.filter);
		backdrops.set(id, name);
	}
	glass.style.setProperty("--lg-filter", `url("#${name}") var(--lg-finish, saturate(1.5))`);
}
// src/internal/optics.ts
const MEDIA = /^(IMG|VIDEO|CANVAS)$/;
const VERTEX$1 = `#version 300 es
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  st = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 size;
uniform float radius;
uniform float turn;
uniform float depth;
uniform float bend;
uniform float split;
uniform float zoom;
uniform float soft;
uniform float finest;
uniform vec2 origin;
uniform vec2 span;
uniform float saturation;
uniform float gain;
uniform vec3 light;
uniform vec4 tint;
uniform float backed;
uniform int count;
uniform vec4 boxes[4];
uniform float rounds[4];
uniform vec4 paints[4];
in vec2 st;
out vec4 colour;

// A coarse level read once shows its texels as blocks. Nine readings a texel
// apart, weighted as a Gaussian, one level finer, are as soft and smooth.
vec3 media(vec2 point, float level) {
  vec2 uv = (origin + point) / span;
  if (level < 0.5) return textureLod(under, uv, level).rgb;
  float finer = max(level - 1.0, 0.0);
  vec2 step_ = exp2(finer) / vec2(textureSize(under, 0));
  vec3 sum = textureLod(under, uv, finer).rgb * 4.0;
  sum += (textureLod(under, uv + vec2(step_.x, 0.0), finer).rgb + textureLod(under, uv - vec2(step_.x, 0.0), finer).rgb +
          textureLod(under, uv + vec2(0.0, step_.y), finer).rgb + textureLod(under, uv - vec2(0.0, step_.y), finer).rgb) * 2.0;
  sum += textureLod(under, uv + step_, finer).rgb + textureLod(under, uv - step_, finer).rgb +
         textureLod(under, uv + vec2(step_.x, -step_.y), finer).rgb + textureLod(under, uv + vec2(-step_.x, step_.y), finer).rgb;
  return sum / 16.0;
}

// What's under the glass at a point: the media, if there is any, then each
// layer over it, a rounded box of one colour, softened as far as the frost.
vec4 seen(vec2 point, float level) {
  vec4 shown = backed > 0.5 ? vec4(media(point, level), 1.0) : vec4(0.0);
  float feather = max(1.0, exp2(soft) * 0.5);
  for (int i = 0; i < 4; i++) {
    if (i >= count) break;
    vec2 q = abs(point - boxes[i].xy) - boxes[i].zw + rounds[i];
    float away = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rounds[i];
    float cover = clamp(0.5 - away / feather, 0.0, 1.0) * paints[i].a;
    shown = shown * (1.0 - cover) + vec4(paints[i].rgb * cover, cover);
  }
  return shown;
}

void main() {
  vec2 point = st * size;
  vec2 from = point - size * 0.5;
  vec2 corner = abs(from) - size * 0.5 + radius;
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - radius;

  // The way in from the rim, turned smoothly round each corner.
  vec2 round = abs(from) - size * 0.5 + turn;
  vec2 out_ = round.x > 0.0 && round.y > 0.0
    ? sign(from) * normalize(round)
    : round.x > round.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y));

  float x = clamp(-edge / max(depth, 0.001), 0.0, 1.0);
  float pull = bend * (1.0 - sqrt((2.0 - x) * x));
  vec2 base = size * 0.5 + from / zoom - out_ * pull;
  vec2 spread = out_ * pull * split;
  // What's bent is also squeezed, so it's read a little softer.
  float level = max(0.0, finest + soft);

  vec4 shown;
  if (dot(spread, spread) < 0.04) {
    shown = seen(base, level);
  } else {
    // Read as softly as the readings are apart, so the colours run into each other and don't band.
    float wide = max(level, finest + log2(max(length(spread) / 3.0, 1.0)));
    vec4 a = seen(base + spread, wide);
    vec4 b = seen(base + spread * 0.6667, wide);
    vec4 c = seen(base + spread * 0.3333, wide);
    vec4 d = seen(base, wide);
    vec4 e = seen(base - spread * 0.3333, wide);
    vec4 f = seen(base - spread * 0.6667, wide);
    vec4 g = seen(base - spread, wide);
    shown = vec4(
      (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
      (b.g * 0.3333 + c.g * 0.6667 + d.g + e.g * 0.6667 + f.g * 0.3333) / 3.0,
      (e.b * 0.3333 + f.b * 0.6667 + g.b) * 0.5,
      (a.a + b.a + c.a + d.a + e.a + f.a + g.a) / 7.0
    );
  }

  // Colours are held times their alpha.
  shown.rgb = min(shown.rgb * gain, shown.a);
  float grey = dot(shown.rgb, vec3(0.2126, 0.7152, 0.0722));
  shown.rgb = clamp(mix(vec3(grey), shown.rgb, saturation), 0.0, shown.a);
  shown = shown * (1.0 - tint.a) + vec4(tint.rgb * tint.a, tint.a);

  // The rim catches the light as the system's key and fill highlights do: a
  // fine line along the edge and a soft glow inside it, brightest where they
  // face the light from the upper left and, less, its echo from the lower right.
  if (light.y > 0.0) {
    float line = clamp(1.0 + edge / light.x, 0.0, 1.0);
    float glow = clamp(1.0 + edge / light.z, 0.0, 1.0);
    float key = clamp(dot(out_, vec2(-0.7071, -0.7071)), 0.0, 1.0);
    float fill = clamp(dot(out_, vec2(0.7071, 0.7071)), 0.0, 1.0);
    float lit = light.y * (0.3 + 0.7 * max(key, 0.6 * fill)) * max(line * line, 0.45 * glow * glow);
    shown = shown * (1.0 - lit) + vec4(lit);
  }
  colour = shown * clamp(0.5 - edge, 0.0, 1.0);
}`;
const UNIFORMS = [
	"size",
	"radius",
	"turn",
	"depth",
	"bend",
	"split",
	"zoom",
	"soft",
	"finest",
	"origin",
	"span",
	"saturation",
	"gain",
	"light",
	"tint",
	"backed",
	"count",
	"boxes",
	"rounds",
	"paints"
];
let shared$1;
let losses = 0;
let made$1 = 0;
function stage$1() {
	if (shared$1 !== void 0) return shared$1;
	shared$1 = null;
	if (typeof document === "undefined") return null;
	try {
		shared$1 = build$1();
	} catch {}
	return shared$1;
}
function build$1() {
	const canvas = document.createElement("canvas");
	const gl = canvas.getContext?.("webgl2", {
		antialias: false,
		depth: false,
		stencil: false,
		premultipliedAlpha: true
	});
	const pen = document.createElement("canvas").getContext?.("2d", { willReadFrequently: true });
	if (!gl || !pen) return null;
	const program = gl.createProgram();
	for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX$1], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
		const shader = gl.createShader(type);
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	gl.useProgram(program);
	gl.uniform1i(gl.getUniformLocation(program, "under"), 0);
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	gl.enable(gl.SCISSOR_TEST);
	canvas.addEventListener("webglcontextlost", () => {
		if (document.visibilityState !== "hidden") losses = performance.now() - made$1 > 1e4 ? 1 : losses + 1;
		shared$1 = losses > 3 ? null : void 0;
		for (const source of sources.values()) source.texture = null;
	}, { once: true });
	made$1 = performance.now();
	const blank = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, blank);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, /* @__PURE__ */ new Uint8Array(4));
	gl.viewport(0, 0, 1, 1);
	gl.scissor(0, 0, 1, 1);
	gl.drawArrays(gl.TRIANGLES, 0, 3);
	pen.drawImage(canvas, 0, 0);
	gl.deleteTexture(blank);
	return {
		canvas,
		gl,
		at: Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])),
		largest: Math.min(Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096, 8192),
		pen
	};
}
const KEPT$1 = 3e4;
const sources = /* @__PURE__ */ new Map();
/** The media's own size, in its pixels, or null until it has one. */
function natural(media) {
	const [width, height] = media instanceof HTMLImageElement ? [media.naturalWidth, media.naturalHeight] : media instanceof HTMLVideoElement ? [media.videoWidth, media.videoHeight] : [media.width, media.height];
	if (!width || !height) return null;
	if (media instanceof HTMLImageElement && !media.complete) return null;
	if (media instanceof HTMLVideoElement && media.readyState < 2) return null;
	return [width, height];
}
const showing = ({ media, shot }, frame) => media instanceof HTMLImageElement ? decodedAs(media) : media instanceof HTMLVideoElement ? shot ?? media.currentTime : frame;
const decodes = /* @__PURE__ */ new WeakMap();
function decodedAs(picture) {
	const of = picture.currentSrc || picture.src;
	if (typeof picture.decode !== "function") return of;
	let decode = decodes.get(picture);
	if (decode?.of !== of) {
		const made = {
			of,
			done: false
		};
		decodes.set(picture, decode = made);
		const settle = () => void (made.done = true);
		picture.decode().then(settle, settle);
	}
	return decode.done ? of : `${of} `;
}
function watch(source) {
	const video = source.media;
	if (video instanceof HTMLCanvasElement) return;
	const loaded = () => {
		if (!source.barred) return;
		source.barred = false;
		const again = [...source.again];
		source.again.clear();
		for (const draw of again) draw();
	};
	const event = video instanceof HTMLVideoElement ? "loadeddata" : "load";
	video.addEventListener(event, loaded);
	source.unwatch = () => video.removeEventListener(event, loaded);
	if (!(video instanceof HTMLVideoElement) || !video.requestVideoFrameCallback) return;
	source.shot = 0;
	const next = () => {
		if (!source.held) return;
		source.shot++;
		video.requestVideoFrameCallback(next);
	};
	video.requestVideoFrameCallback(next);
}
/** Brings the source's texture up to date. False until there's something to show. */
function refresh(on, source, frame) {
	if (source.barred) return false;
	if (source.frame === frame) return !!source.texture;
	source.frame = frame;
	const { media } = source;
	if (!media.isConnected) return !!source.texture;
	if (media instanceof HTMLCanvasElement) painted = true;
	const own = natural(media);
	if (!own) return !!source.texture;
	const shows = showing(source, frame);
	if (source.texture && shows === source.shows) return true;
	const { gl } = on;
	if (!source.texture) {
		source.texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, source.texture);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	} else gl.bindTexture(gl.TEXTURE_2D, source.texture);
	try {
		const fits = Math.min(1, on.largest / own[0], on.largest / own[1]);
		if (fits < 1) {
			const paper = on.pen.canvas;
			paper.width = Math.floor(own[0] * fits);
			paper.height = Math.floor(own[1] * fits);
			on.pen.drawImage(media, 0, 0, paper.width, paper.height);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
			[source.width, source.height] = [paper.width, paper.height];
		} else {
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
			[source.width, source.height] = own;
		}
	} catch {
		source.barred = true;
		gl.deleteTexture(source.texture);
		source.texture = null;
		for (const lens of source.lenses) lens.bar();
		return false;
	}
	gl.generateMipmap(gl.TEXTURE_2D);
	source.shows = shows;
	source.version++;
	return true;
}
/** How far a filter's `name()` goes, as a number: 1 where it has none. */
function amountOf(filter, name) {
	const [, amount, percent] = new RegExp(`${name}\\(\\s*([\\d.]+)(%?)\\s*\\)`).exec(filter) ?? [];
	return amount ? parseFloat(amount) / (percent ? 100 : 1) : 1;
}
/**
* How glass finishes what's behind it before its tint, as styles.css does:
* brightened by `gain`, which clips its highlights, then saturated. Read from
* its `--lg-filter` where that's set, else from `--lg-gain` and `--lg-saturate`.
*/
function finishOf(style) {
	const filter = style.getPropertyValue("--lg-filter");
	if (filter.trim()) return {
		gain: amountOf(filter, "brightness"),
		saturation: amountOf(filter, "saturate")
	};
	const gain = parseFloat(style.getPropertyValue("--lg-gain"));
	const saturation = parseFloat(style.getPropertyValue("--lg-saturate"));
	return {
		gain: Number.isFinite(gain) ? gain : 1,
		saturation: Number.isFinite(saturation) ? saturation : 1.5
	};
}
/** Where the media's pixels lie on the page: its box, as `object-fit` and `object-position` place them in it. */
function placed(media, own, style) {
	const box = media.getBoundingClientRect();
	const fit = style.objectFit;
	if (fit === "fill" || !fit) return box;
	const across = box.width / own[0];
	const down = box.height / own[1];
	let scale = fit === "cover" ? Math.max(across, down) : fit === "contain" ? Math.min(across, down) : 1;
	if (fit === "none" || fit === "scale-down") {
		const laid = media.offsetWidth ? box.width / media.offsetWidth : 1;
		scale = fit === "none" ? laid : Math.min(laid, across, down);
	}
	const width = own[0] * scale;
	const height = own[1] * scale;
	const [x = "50%", y = "50%"] = style.objectPosition.split(" ");
	const along = (value, free, laid) => value.endsWith("%") ? free * parseFloat(value) / 100 : (parseFloat(value) || 0) * laid;
	return new DOMRect(box.x + along(x, box.width - width, media.offsetWidth ? box.width / media.offsetWidth : 1), box.y + along(y, box.height - height, media.offsetHeight ? box.height / media.offsetHeight : 1), width, height);
}
const lenses$1 = /* @__PURE__ */ new Set();
let ticking$1 = 0;
let frames$1 = 0;
let painted = false;
const LATER = -1;
let after;
function later() {
	if (!after) {
		after = new MessageChannel();
		after.port1.onmessage = () => {
			if (ticking$1 === LATER) ticking$1 = lenses$1.size ? requestAnimationFrame(tick$1) : 0;
		};
	}
	ticking$1 = LATER;
	after.port2.postMessage(0);
}
function tick$1() {
	frames$1++;
	painted = false;
	const on = stage$1();
	if (on) for (const lens of lenses$1) lens.draw(on, frames$1);
	else {
		for (const lens of [...lenses$1]) lens.bar(true);
		lenses$1.clear();
	}
	if (!lenses$1.size) ticking$1 = 0;
	else if (painted && typeof MessageChannel !== "undefined") later();
	else ticking$1 = requestAnimationFrame(tick$1);
}
const colours = /* @__PURE__ */ new Map();
let swatch;
function parse$1(colour) {
	let parsed = colours.get(colour);
	if (parsed) return parsed;
	if (swatch === void 0) {
		const canvas = document.createElement("canvas");
		canvas.width = canvas.height = 1;
		swatch = canvas.getContext("2d", { willReadFrequently: true });
	}
	const pen = swatch;
	if (!pen) return [
		0,
		0,
		0,
		0
	];
	pen.clearRect(0, 0, 1, 1);
	pen.fillStyle = "#0000";
	pen.fillStyle = colour;
	pen.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;
	parsed = [
		r / 255,
		g / 255,
		b / 255,
		a / 255
	];
	if (colours.size > 64) colours.clear();
	colours.set(colour, parsed);
	return parsed;
}
/** Whether glass over `source` draws all of itself: it's a picture, a video or a canvas, and there's WebGL 2. */
const drawsWhole = (source) => MEDIA.test(source.tagName) && !!stage$1();
/** Whether there's WebGL 2 to draw glass with at all. */
const drawsGlass = () => !!stage$1();
/** How wide the glass's bevel is, in px: `--lg-glass-depth` of half its shorter side when that's set. */
function bevel(style, shape, options) {
	const share = parseFloat(style.getPropertyValue("--lg-glass-depth"));
	return Number.isFinite(share) ? Math.max(0, Math.min(1, share)) * Math.min(shape.width, shape.height) / 2 : depthOf(shape, options);
}
const hole = (shape) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${shape.width} ${shape.height}' preserveAspectRatio='none'><rect width='${shape.width}' height='${shape.height}' rx='${shape.radius}'/></svg>`)}")`;
/**
* Makes `glass` a lens that draws its whole face, in a canvas kept inside
* it, under everything else it holds: `media` bent, and over it the layers
* of `optic`. It follows the glass and what's under it by itself, each
* frame, so `update` does nothing.
*/
function createOpticLens(glass, media, options, optic = {}) {
	const { layers, replaces, tune, instead } = optic;
	let other = null;
	const layer = document.createElement("i");
	layer.className = "lg-drawn";
	layer.setAttribute("aria-hidden", "true");
	const canvas = document.createElement("canvas");
	const to = canvas.getContext("2d");
	layer.append(canvas);
	let source = media ? sources.get(media) : void 0;
	if (media && !source) {
		source = {
			media,
			texture: null,
			width: 0,
			height: 0,
			shows: void 0,
			frame: -1,
			version: 0,
			barred: false,
			lenses: /* @__PURE__ */ new Set(),
			held: 0,
			again: /* @__PURE__ */ new Set()
		};
		sources.set(media, source);
	}
	if (source && !source.held++) {
		clearTimeout(source.spare);
		source.unwatch?.();
		watch(source);
	}
	const from = source ?? null;
	const ready = whenIdle(() => {
		if (gone || matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)").matches) return;
		const on = stage$1();
		if (on && from && !from.texture && media instanceof HTMLImageElement) refresh(on, from, frames$1);
	});
	const boxes = /* @__PURE__ */ new Float32Array(16);
	const rounds = /* @__PURE__ */ new Float32Array(4);
	const paints = /* @__PURE__ */ new Float32Array(16);
	let active = false;
	let gone = false;
	let shape = null;
	let depth = 0;
	let bend = 0;
	let dispersion = 0;
	let blur = 0;
	let saturation = 1.5;
	let gain = 1;
	let zoom = 1;
	let last = "";
	let was = "";
	let cut = "";
	let masked = "";
	let style = null;
	let fit = null;
	const read = () => {
		style = getComputedStyle(glass);
		fit = media ? getComputedStyle(media) : null;
		shape = shapeOf(glass, style);
		if (!shape) return;
		if (tune) {
			depth = tune.depth * Math.min(shape.width, shape.height) / 2;
			bend = tune.bend * depth;
			({dispersion, blur} = tune);
			saturation = tune.saturate ?? 1.5;
			gain = 1;
			zoom = tune.zoom ?? 1;
		} else {
			depth = bevel(style, shape, options);
			const tuned = tuning(style, shape, options);
			bend = tuned.reach / Math.max(depthOf(shape, options), .001) * depth * .5;
			dispersion = tuned.dispersion;
			const frost = parseFloat(style.getPropertyValue("--lg-blur"));
			blur = Number.isFinite(frost) ? frost : 3;
			({gain, saturation} = finishOf(style));
			const grown = parseFloat(style.getPropertyValue("--lg-glass-zoom"));
			zoom = Number.isFinite(grown) ? Math.max(.25, Math.min(8, grown)) : 1;
		}
		cut = replaces ? hole(shape) : "";
		const now = [
			shape.width,
			shape.height,
			shape.radius,
			depth,
			bend,
			dispersion,
			blur,
			saturation,
			gain,
			zoom
		].join("|");
		if (now === was) return;
		was = now;
		last = "";
		masked = "";
	};
	const show = (on) => {
		if (on) {
			if (layer.parentNode !== glass) glass.prepend(layer);
		} else {
			layer.remove();
			glass.removeAttribute("data-drawn");
		}
	};
	const retry = () => {
		if (gone || !other) return;
		other.setActive(false);
		other.destroy();
		other = null;
		if (!active) return;
		active = false;
		lens.setActive(true);
	};
	const drawn = {
		bar(lost) {
			if (layers && !lost) return;
			show(false);
			if (replaces) mask(replaces);
			masked = "";
			from?.lenses.delete(drawn);
			lenses$1.delete(drawn);
			if (other || !instead) return;
			other = instead();
			if (!lost) from?.again.add(retry);
			if (active) other.setActive(true);
		},
		draw(on, frame) {
			if (!to || !shape || !style) return;
			if (glass.offsetWidth !== shape.width || glass.offsetHeight !== shape.height) {
				read();
				if (!shape) return;
			}
			const at = glass.getBoundingClientRect();
			if (!at.width || !at.height || at.bottom < 0 || at.right < 0 || at.top > innerHeight || at.left > innerWidth) return;
			if (layer.checkVisibility?.() === false) return;
			const density = Math.min(devicePixelRatio || 1, 2);
			let box = at;
			const backing = from && !(from.barred && layers) ? from : null;
			if (backing && media && fit) {
				if (!refresh(on, backing, frame)) return;
				const own = natural(media);
				if (!own) return;
				box = placed(media, own, fit);
				if (!box.width || !box.height) return;
			}
			if (layer.parentNode !== glass) show(true);
			if (replaces && !backing) {
				const behind = replaces.getBoundingClientRect();
				const unit = replaces.offsetWidth ? behind.width / replaces.offsetWidth : 1;
				const position = `${((at.x - behind.x) / unit).toFixed(2)}px ${((at.y - behind.y) / unit).toFixed(2)}px, 0 0`;
				const size = `${(at.width / unit).toFixed(2)}px ${(at.height / unit).toFixed(2)}px, 100% 100%`;
				if (position + size !== masked) {
					masked = position + size;
					mask(replaces, {
						image: `${cut}, linear-gradient(#000, #000)`,
						position,
						size
					});
				}
			}
			let count = 0;
			for (const each of layers?.() ?? []) {
				if (count === 4) break;
				const its = each.getBoundingClientRect();
				if (!its.width || !its.height) continue;
				const look = getComputedStyle(each);
				const [r, g, b, a] = parse$1(look.backgroundColor);
				const alpha = a * (parseFloat(look.opacity) || 0);
				if (alpha <= 0) continue;
				const grown = each.offsetWidth ? its.width / each.offsetWidth : 1;
				boxes.set([
					(its.x + its.width / 2 - at.x) * density,
					(its.y + its.height / 2 - at.y) * density,
					its.width / 2 * density,
					its.height / 2 * density
				], count * 4);
				rounds[count] = Math.min(parseFloat(look.borderTopLeftRadius) || 0, each.offsetWidth / 2, each.offsetHeight / 2) * grown * density;
				paints.set([
					r,
					g,
					b,
					alpha
				], count * 4);
				count++;
			}
			const tint = style.backgroundColor;
			const key = [
				(at.x - box.x).toFixed(2),
				(at.y - box.y).toFixed(2),
				at.width.toFixed(2),
				at.height.toFixed(2),
				box.width.toFixed(2),
				box.height.toFixed(2),
				density,
				depth,
				bend,
				dispersion,
				blur,
				tint,
				backing?.version,
				count,
				count ? boxes.subarray(0, count * 4).join() + rounds.subarray(0, count).join() + paints.subarray(0, count * 4).join() : ""
			].join("|");
			if (key === last) return;
			last = key;
			const width = Math.round(at.width * density);
			const height = Math.round(at.height * density);
			const { gl, at: set } = on;
			const roomy = (side) => Math.ceil(side * 1.25 / 64) * 64;
			if (on.canvas.width < width) on.canvas.width = roomy(width);
			if (on.canvas.height < height) on.canvas.height = roomy(height);
			const scale = Math.min(at.width, at.height) / Math.min(shape.width, shape.height) * density;
			const round = Math.min(Math.max(shape.radius, depth), Math.min(shape.width, shape.height) / 2);
			gl.viewport(0, 0, width, height);
			gl.scissor(0, 0, width, height);
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, backing?.texture ?? null);
			gl.uniform1f(set.backed, backing ? 1 : 0);
			gl.uniform1i(set.count, count);
			if (count) {
				gl.uniform4fv(set.boxes, boxes);
				gl.uniform1fv(set.rounds, rounds);
				gl.uniform4fv(set.paints, paints);
			}
			gl.uniform2f(set.size, width, height);
			gl.uniform1f(set.radius, shape.radius * scale);
			gl.uniform1f(set.turn, round * scale);
			gl.uniform1f(set.depth, depth * scale);
			gl.uniform1f(set.bend, bend * scale);
			gl.uniform1f(set.split, .2 * dispersion);
			gl.uniform1f(set.zoom, zoom);
			gl.uniform2f(set.origin, (at.x - box.x) * density, (at.y - box.y) * density);
			gl.uniform2f(set.span, box.width * density, box.height * density);
			const texels = from ? Math.max(from.width / (box.width * density), from.height / (box.height * density)) : 1;
			gl.uniform1f(set.finest, Math.log2(Math.max(texels, .001)));
			gl.uniform1f(set.soft, Math.log2(Math.max(1, 2.5 * blur * scale)));
			gl.uniform1f(set.saturation, saturation);
			gl.uniform1f(set.gain, gain);
			gl.uniform3f(set.light, 1.5 * density, tune?.rim ?? 0, Math.max(1.5 * density, .07 * Math.min(width, height)));
			gl.uniform4f(set.tint, ...parse$1(tint));
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
			} else to.clearRect(0, 0, width, height);
			to.drawImage(on.canvas, 0, on.canvas.height - height, width, height, 0, 0, width, height);
			if (!glass.hasAttribute("data-drawn")) glass.setAttribute("data-drawn", "whole");
		}
	};
	const lens = {
		setActive(next) {
			if (next === active) return;
			active = next;
			if (instead && !other && (layers ? !stage$1() : from?.barred)) {
				other = instead();
				if (stage$1()) from?.again.add(retry);
			}
			if (other) return other.setActive(next);
			if (active) {
				if (from?.barred && !layers || !stage$1()) return;
				read();
				show(true);
				from?.lenses.add(drawn);
				lenses$1.add(drawn);
				drawn.draw(stage$1(), frames$1);
				ticking$1 ||= requestAnimationFrame(tick$1);
			} else {
				show(false);
				if (replaces) mask(replaces);
				masked = "";
				from?.lenses.delete(drawn);
				lenses$1.delete(drawn);
			}
		},
		update(amount) {
			other?.update(amount);
		},
		refit() {
			if (other) other.refit();
			else if (active) read();
		},
		destroy() {
			if (gone) return;
			gone = true;
			ready();
			lens.setActive(false);
			other?.destroy();
			from?.again.delete(retry);
			if (!from || !media || --from.held > 0) return;
			from.spare = setTimeout(() => {
				if (from.held) return;
				from.unwatch?.();
				if (from.texture && shared$1) shared$1.gl.deleteTexture(from.texture);
				from.texture = null;
				if (sources.get(media) === from) sources.delete(media);
			}, KEPT$1);
		}
	};
	return lens;
}
// src/internal/drawn.ts
/** Whether this browser draws its lenses rather than filtering with them. */
const drawsLens = () => boxUnits() && !!stage();
const clamp$5 = (value, min, max) => Math.min(max, Math.max(min, value));
const VERTEX = `#version 300 es
out vec2 uv;
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  st = (corner + 1.0) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const BEND = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform vec2 size;
uniform vec2 window;
uniform vec2 origin;
uniform float scale;
uniform float reach;
uniform float split;
in vec2 st;
out vec4 colour;

vec4 at(vec2 point) {
  vec2 from = (origin + point * scale) / window;
  if (any(lessThan(from, vec2(0.0))) || any(greaterThan(from, vec2(1.0)))) return vec4(0.0);
  return texture(under, from);
}

void main() {
  vec2 point = st * size;
  vec2 pull = texture(field, st).rg * reach;
  vec4 red = at(point - pull * (1.0 + 0.2 * split));
  vec4 green = at(point - pull * (1.0 + 0.1 * split));
  vec4 blue = at(point - pull);
  colour = vec4(red.r, green.g, blue.b, (red.a + green.a + blue.a) / 3.0);
}`;
const SOFTEN = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 stride;
in vec2 st;
out vec4 colour;
void main() {
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float x = float(i) * 0.375;
    float weight = exp(-0.5 * x * x);
    sum += texture(under, st + stride * x) * weight;
    total += weight;
  }
  colour = sum / total;
}`;
const FINISH = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform float saturation;
uniform float gain;
uniform vec4 tint;
in vec2 uv;
out vec4 colour;
void main() {
  vec4 lens = texture(field, uv);
  vec4 seen = texture(under, uv);
  seen.rgb = min(seen.rgb * gain, seen.a);
  float grey = dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722));
  seen.rgb = clamp(mix(vec3(grey), seen.rgb, saturation), 0.0, seen.a);
  seen.rgb = seen.rgb * (1.0 - tint.a) + tint.rgb * tint.a * seen.a;
  colour = seen * min(lens.b, lens.a);
}`;
let shared;
function stage() {
	if (shared !== void 0) return shared;
	shared = null;
	if (typeof document === "undefined") return null;
	try {
		shared = build();
	} catch {}
	return shared;
}
function build() {
	const canvas = document.createElement("canvas");
	const paper = document.createElement("canvas");
	const gl = canvas.getContext?.("webgl2", {
		antialias: false,
		depth: false,
		stencil: false
	});
	const pen = paper.getContext?.("2d");
	if (!gl || !pen) return null;
	const step = (fragment, ...names) => {
		const program = gl.createProgram();
		for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
			const shader = gl.createShader(type);
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
		gl.useProgram(program);
		gl.uniform1i(gl.getUniformLocation(program, "under"), 0);
		gl.uniform1i(gl.getUniformLocation(program, "field"), 1);
		return {
			program,
			at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]))
		};
	};
	const bend = step(BEND, "size", "window", "origin", "scale", "reach", "split");
	const soften = step(SOFTEN, "stride");
	const finish = step(FINISH, "saturation", "gain", "tint");
	if (!bend || !soften || !finish) return null;
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	gl.enable(gl.SCISSOR_TEST);
	const under = texture(gl);
	const frame = gl.createFramebuffer();
	canvas.addEventListener("webglcontextlost", () => {
		shared = void 0;
	});
	return {
		canvas,
		gl,
		bend,
		soften,
		finish,
		under,
		largest: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096,
		drawn: /* @__PURE__ */ new Map(),
		frame,
		paper,
		pen
	};
}
function texture(gl) {
	const made = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, made);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return made;
}
const percent = (value, fallback) => value?.endsWith("%") ? parseFloat(value) / 100 : value === "left" || value === "top" ? 0 : value === "right" || value === "bottom" ? 1 : fallback;
function rounded(pen, box, radius) {
	pen.beginPath();
	if (radius > 0 && pen.roundRect) pen.roundRect(box.x, box.y, box.width, box.height, Math.min(radius, box.width / 2, box.height / 2));
	else pen.rect(box.x, box.y, box.width, box.height);
}
function place(pen, media, across, down, box, fit, position, radius) {
	if (!across || !down || !box.width || !box.height) return;
	let width = box.width;
	let height = box.height;
	const cover = Math.max(box.width / across, box.height / down);
	const contain = Math.min(box.width / across, box.height / down);
	const scale = fit === "cover" ? cover : fit === "contain" ? contain : fit === "scale-down" ? Math.min(1, contain) : fit === "none" ? 1 : 0;
	if (scale) {
		width = across * scale;
		height = down * scale;
	}
	const [x, y] = position.split(" ");
	pen.save();
	rounded(pen, box, radius);
	pen.clip();
	pen.drawImage(media, box.x + (box.width - width) * percent(x, .5), box.y + (box.height - height) * percent(y, .5), width, height);
	pen.restore();
}
function split(list) {
	const parts = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < list.length; i++) if (list[i] === "(") depth++;
	else if (list[i] === ")") depth--;
	else if (list[i] === "," && !depth) {
		parts.push(list.slice(from, i).trim());
		from = i + 1;
	}
	parts.push(list.slice(from).trim());
	return parts;
}
const SIDES = {
	top: 0,
	right: 90,
	bottom: 180,
	left: 270
};
function gradient(pen, value, box) {
	const inner = /^linear-gradient\((.*)\)$/s.exec(value)?.[1];
	if (!inner) return null;
	const stops = split(inner);
	let angle = 180;
	const first = stops[0];
	if (/^-?[\d.]+deg$/.test(first)) {
		angle = parseFloat(first);
		stops.shift();
	} else if (first.startsWith("to ")) {
		const [a, b] = first.slice(3).split(" ");
		if (b === void 0) angle = SIDES[a] ?? 180;
		else {
			const across = a === "left" || b === "left" ? -1 : 1;
			const up = a === "top" || b === "top" ? 1 : -1;
			angle = Math.atan2(across * box.height, up * box.width) * 180 / Math.PI;
		}
		stops.shift();
	}
	const radians = angle * Math.PI / 180;
	const dx = Math.sin(radians);
	const dy = -Math.cos(radians);
	const half = (Math.abs(box.width * dx) + Math.abs(box.height * dy)) / 2;
	const cx = box.x + box.width / 2;
	const cy = box.y + box.height / 2;
	const made = pen.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
	const placed = stops.map((stop) => {
		const at = /^(.*?)\s+(-?[\d.]+)(%|px)$/.exec(stop);
		return at ? {
			colour: at[1],
			at: at[3] === "%" ? parseFloat(at[2]) / 100 : parseFloat(at[2]) / (2 * half)
		} : {
			colour: stop,
			at: NaN
		};
	});
	if (placed.length < 2) return null;
	if (Number.isNaN(placed[0].at)) placed[0].at = 0;
	if (Number.isNaN(placed.at(-1).at)) placed.at(-1).at = 1;
	for (let i = 1; i < placed.length; i++) {
		if (!Number.isNaN(placed[i].at)) continue;
		let next = i;
		while (Number.isNaN(placed[next].at)) next++;
		for (let k = i; k < next; k++) placed[k].at = placed[i - 1].at + (placed[next].at - placed[i - 1].at) * (k - i + 1) / (next - i + 1);
	}
	try {
		let last = 0;
		for (const stop of placed) made.addColorStop(last = clamp$5(Math.max(stop.at, last), 0, 1), stop.colour);
	} catch {
		return null;
	}
	return made;
}
const images = /* @__PURE__ */ new Map();
function image(url, loaded) {
	let made = images.get(url);
	if (!made) {
		made = new Image();
		made.crossOrigin = "anonymous";
		made.src = url;
		images.set(url, made);
	}
	if (!made.complete) made.addEventListener("load", loaded, { once: true });
	return made;
}
const INKED = [
	"fill",
	"stroke",
	"stroke-width",
	"stroke-linecap",
	"stroke-linejoin",
	"stroke-dasharray",
	"opacity",
	"fill-opacity",
	"stroke-opacity"
];
function drawing(element, style) {
	const copy = element.cloneNode(true);
	const originals = [element, ...element.querySelectorAll("*")];
	const copies = [copy, ...copy.querySelectorAll("*")];
	originals.forEach((original, i) => {
		const look = original === element ? style : getComputedStyle(original);
		for (const name of INKED) copies[i].style.setProperty(name, look.getPropertyValue(name));
	});
	const box = element.getBoundingClientRect();
	copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	copy.setAttribute("width", String(box.width || 1));
	copy.setAttribute("height", String(box.height || 1));
	for (const name of [
		"width",
		"height",
		"transform",
		"translate",
		"rotate",
		"scale"
	]) copy.style.removeProperty(name);
	copy.style.color = style.color;
	return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}
const transparent = (colour) => colour === "transparent" || /,\s*0\)$|\/\s*0\)$/.test(colour);
function boxes$1(element, style, alpha, changed, pieces) {
	const radius = parseFloat(style.borderTopLeftRadius) || 0;
	const colour = style.backgroundColor;
	const layer = split(style.backgroundImage).at(-1);
	const url = /^url\(["']?(.*?)["']?\)$/.exec(layer)?.[1];
	const picture = url ? image(url, changed) : null;
	const filled = !transparent(colour);
	if (filled || layer !== "none") {
		const size = style.backgroundSize.split(",").at(-1).trim();
		const position = style.backgroundPosition.split(",").at(-1).trim();
		pieces.push({
			element,
			alpha,
			media: picture ?? void 0,
			paint(pen, box) {
				if (filled) {
					pen.fillStyle = colour;
					rounded(pen, box, radius);
					pen.fill();
				}
				if (picture) {
					if (!this.barred && picture.complete && picture.naturalWidth) {
						const fit = size === "cover" || size === "contain" ? size : size === "auto" ? "none" : "fill";
						place(pen, picture, picture.naturalWidth, picture.naturalHeight, box, fit, position, radius);
					}
					return;
				}
				const fill = gradient(pen, layer, box);
				if (!fill) return;
				pen.fillStyle = fill;
				rounded(pen, box, radius);
				pen.fill();
			}
		});
	}
	const fit = style.objectFit;
	const position = style.objectPosition;
	if (element instanceof HTMLImageElement) {
		if (!element.complete) element.addEventListener("load", changed, { once: true });
		pieces.push({
			element,
			alpha,
			media: element,
			paint(pen, box) {
				if (!this.barred && element.complete && element.naturalWidth) place(pen, element, element.naturalWidth, element.naturalHeight, box, fit, position, radius);
			}
		});
	} else if (element instanceof HTMLVideoElement) pieces.push({
		element,
		alpha,
		media: element,
		live: () => `${element.currentTime}|${element.readyState}`,
		paint(pen, box) {
			if (!this.barred && element.readyState >= 2) place(pen, element, element.videoWidth, element.videoHeight, box, fit, position, radius);
		}
	});
	else if (element instanceof SVGSVGElement) {
		const picture = image(drawing(element, style), changed);
		pieces.push({
			element,
			alpha,
			paint(pen, box) {
				if (picture.complete && picture.naturalWidth) pen.drawImage(picture, box.x, box.y, box.width, box.height);
			}
		});
	} else if (element instanceof HTMLCanvasElement) {
		let frame = 0;
		pieces.push({
			element,
			alpha,
			media: element,
			live: () => frame++,
			paint(pen, box) {
				if (!this.barred && element.width && element.height) place(pen, element, element.width, element.height, box, "fill", position, radius);
			}
		});
	}
}
function words(node, style, pen, origin) {
	const found = [];
	const range = document.createRange();
	const metrics = pen.measureText("x");
	const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
	const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
	const upper = style.textTransform === "uppercase";
	const lower = style.textTransform === "lowercase";
	let word = null;
	let right = 0;
	let top = 0;
	let at = 0;
	for (const letter of node.data) {
		range.setStart(node, at);
		range.setEnd(node, at += letter.length);
		const box = range.getClientRects()[0];
		if (!box || !box.width || !letter.trim()) {
			word = null;
			continue;
		}
		if (word && (Math.abs(box.top - top) > box.height / 2 || box.left < right - 1)) word = null;
		if (!word) {
			const baseline = box.top + (box.height - ascent - descent) / 2 + ascent;
			found.push(word = {
				text: "",
				x: box.left - origin.left,
				y: baseline - origin.top
			});
			top = box.top;
		}
		word.text += upper ? letter.toUpperCase() : lower ? letter.toLowerCase() : letter;
		right = box.right;
	}
	return found;
}
function text(node, parent, style, alpha, pen, pieces) {
	if (!node.data.trim()) return;
	const box = parent.getBoundingClientRect();
	const grown = parent instanceof HTMLElement && parent.offsetHeight ? box.height / parent.offsetHeight : 1;
	const font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * grown}px ${style.fontFamily}`;
	const spacing = style.letterSpacing === "normal" ? "0px" : `${parseFloat(style.letterSpacing) * grown}px`;
	const colour = style.webkitTextFillColor || style.color;
	pen.font = font;
	const found = words(node, style, pen, box);
	if (!found.length || transparent(colour)) return;
	pieces.push({
		element: parent,
		alpha,
		paint(to, box) {
			to.font = font;
			to.fillStyle = colour;
			to.textBaseline = "alphabetic";
			if ("letterSpacing" in to) to.letterSpacing = spacing;
			for (const word of found) to.fillText(word.text, box.x + word.x, box.y + word.y);
			if ("letterSpacing" in to) to.letterSpacing = "0px";
		}
	});
}
const scenes = /* @__PURE__ */ new Map();
function scene(source) {
	const found = scenes.get(source);
	if (found) return found;
	const made = {
		source,
		lenses: /* @__PURE__ */ new Set(),
		pieces: [],
		stale: true,
		version: 0,
		measured: -1,
		from: new DOMRect(),
		boxes: [],
		key: "",
		whole: null,
		stop() {}
	};
	const mark = () => {
		made.stale = true;
	};
	const observer = new MutationObserver((records) => {
		if (records.some((record) => !(record.target instanceof Element) || !record.target.closest(".lg-drawn"))) mark();
	});
	observer.observe(source, {
		subtree: true,
		childList: true,
		characterData: true,
		attributes: true
	});
	const resizes = new ResizeObserver(mark);
	resizes.observe(source);
	window.addEventListener("resize", mark);
	source.addEventListener("load", mark, true);
	document.fonts?.addEventListener?.("loadingdone", mark);
	const theme = new MutationObserver(mark);
	theme.observe(document.documentElement, { attributes: true });
	const scheme = matchMedia("(prefers-color-scheme: dark)");
	scheme.addEventListener?.("change", mark);
	made.stop = () => {
		theme.disconnect();
		scheme.removeEventListener?.("change", mark);
		observer.disconnect();
		resizes.disconnect();
		window.removeEventListener("resize", mark);
		source.removeEventListener("load", mark, true);
		document.fonts?.removeEventListener?.("loadingdone", mark);
		const { whole } = made;
		if (whole && whole.of === shared) whole.of.gl.deleteTexture(whole.texture);
		made.whole = null;
	};
	scenes.set(source, made);
	return made;
}
function survey(made, pen) {
	made.stale = false;
	made.version++;
	const pieces = made.pieces = [];
	const changed = () => {
		made.version++;
	};
	const visit = (element, alpha) => {
		const style = getComputedStyle(element);
		if (style.display === "none" || element.classList.contains("lg-drawn")) return;
		alpha *= parseFloat(style.opacity) || 0;
		if (alpha <= 0) return;
		const shown = style.visibility !== "hidden";
		if (shown) boxes$1(element, style, alpha, changed, pieces);
		if (element instanceof SVGSVGElement) return;
		for (const child of element.childNodes) if (child instanceof Element) visit(child, alpha);
		else if (shown && child instanceof Text) text(child, element, style, alpha, pen, pieces);
	};
	visit(made.source, 1);
}
function measure(made, frame, pen) {
	if (made.measured === frame) return;
	made.measured = frame;
	if (made.stale) survey(made, pen);
	const from = made.from = made.source.getBoundingClientRect();
	let key = `${made.version}`;
	made.boxes = made.pieces.map((piece) => {
		const box = piece.element.getBoundingClientRect();
		key += `|${(box.x - from.x).toFixed(2)},${(box.y - from.y).toFixed(2)},${box.width.toFixed(2)},${box.height.toFixed(2)}`;
		if (piece.live) key += `,${piece.live()}`;
		return box;
	});
	made.key = key;
}
function readable(media) {
	const probe = document.createElement("canvas");
	probe.width = probe.height = 1;
	const pen = probe.getContext("2d");
	try {
		pen.drawImage(media, 0, 0, 1, 1);
		pen.getImageData(0, 0, 1, 1);
		return true;
	} catch {
		return false;
	}
}
function paintInto(on, made, target, left, top, density, across, down, near) {
	const { gl, pen, paper } = on;
	const from = made.from;
	if (paper.width !== across || paper.height !== down) {
		paper.width = across;
		paper.height = down;
	}
	const paint = () => {
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, across, down);
		pen.setTransform(density, 0, 0, density, -left * density, -top * density);
		pen.save();
		pen.beginPath();
		pen.rect(from.x, from.y, from.width, from.height);
		pen.clip();
		made.pieces.forEach((piece, i) => {
			const box = made.boxes[i];
			if (near && (box.right < near.left || box.left > near.right || box.bottom < near.top || box.top > near.bottom)) return;
			pen.globalAlpha = piece.alpha;
			piece.paint(pen, box);
		});
		pen.restore();
	};
	const upload = () => {
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, target);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
	};
	paint();
	try {
		upload();
		return true;
	} catch {
		for (const piece of made.pieces) if (piece.media && !piece.barred) piece.barred = !readable(piece.media);
		paper.width = across;
		paint();
		try {
			upload();
			return true;
		} catch {
			return false;
		}
	}
}
const WHOLE = 1 << 23;
function paintWhole(on, made, density) {
	const { width, height } = made.from;
	if (!width || !height || made.pieces.some((piece) => piece.live)) return null;
	const finest = Math.min(density, on.largest / Math.max(width, height), Math.sqrt(WHOLE / (width * height)));
	if (finest < Math.min(density, 2)) return null;
	const key = `${made.key}|${finest}`;
	let whole = made.whole;
	if (whole?.of === on && whole.key === key) return whole;
	if (whole?.of !== on) whole = made.whole = {
		texture: texture(on.gl),
		of: on,
		key: "",
		density: 0,
		across: 0,
		down: 0
	};
	whole.key = "";
	whole.density = finest;
	whole.across = Math.ceil(width * finest);
	whole.down = Math.ceil(height * finest);
	if (!paintInto(on, made, whole.texture, made.from.x, made.from.y, finest, whole.across, whole.down, null)) return null;
	on.paper.width = on.paper.height = 0;
	whole.key = key;
	return whole;
}
const lenses = /* @__PURE__ */ new Set();
let ticking = 0;
let frames = 0;
function tick() {
	frames++;
	for (const lens of lenses) lens.draw(frames);
	ticking = lenses.size ? requestAnimationFrame(tick) : 0;
}
const fields = /* @__PURE__ */ new Map();
function parse(pen, colour) {
	pen.fillStyle = "#0000";
	pen.fillStyle = colour;
	const value = String(pen.fillStyle);
	if (value.startsWith("#")) {
		const [r, g, b] = [
			1,
			3,
			5
		].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
		return [
			r,
			g,
			b,
			1
		];
	}
	const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
	return [
		r / 255,
		g / 255,
		b / 255,
		a
	];
}
/**
* Makes `glass` a lens over `content` that draws its own bent rim, in a
* canvas kept inside it, under everything else it holds. It follows the
* glass and the content by itself, each frame, so `update` does nothing.
*/
function createDrawnLens(glass, content, options) {
	const made = scene(content);
	const layer = document.createElement("i");
	layer.className = "lg-drawn";
	layer.setAttribute("aria-hidden", "true");
	const canvas = document.createElement("canvas");
	const to = canvas.getContext("2d");
	layer.append(canvas);
	let active = false;
	let shape = null;
	let reach = 0;
	let dispersion = 0;
	let blur = 0;
	let fieldKey = "";
	let field = null;
	let fieldOf = null;
	let last = "";
	let was = "";
	const read = () => {
		const style = getComputedStyle(glass);
		shape = shapeOf(glass, style);
		if (!shape) return;
		({reach, dispersion} = tuning(style, shape, options));
		const frost = parseFloat(style.getPropertyValue("--lg-blur"));
		blur = Number.isFinite(frost) ? frost : 3;
		const density = Math.min(devicePixelRatio || 1, 2);
		const key = [
			shape.width,
			shape.height,
			shape.radius,
			density,
			JSON.stringify(options)
		].join("|");
		if (key !== fieldKey) field = null;
		fieldKey = key;
		const now = [
			key,
			reach,
			dispersion,
			blur
		].join("|");
		if (now === was) return;
		was = now;
		last = "";
	};
	const pull = (on) => {
		if (field && fieldOf === on) return field;
		let drawn = fields.get(fieldKey);
		if (!drawn) {
			if (fields.size > 32) fields.clear();
			const density = Math.min(devicePixelRatio || 1, 2);
			fields.set(fieldKey, drawn = lensField(shape, options, density));
		}
		const { gl } = on;
		gl.activeTexture(gl.TEXTURE1);
		field = texture(gl);
		fieldOf = on;
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, drawn.columns, drawn.rows, 0, gl.RGBA, gl.FLOAT, drawn.data);
		return field;
	};
	const drawn = { draw(frame) {
		const on = stage();
		if (!on || !to || !shape) return;
		if (layer.parentNode !== glass) glass.prepend(layer);
		const at = glass.getBoundingClientRect();
		if (!at.width || !at.height || at.bottom < 0 || at.right < 0 || at.top > innerHeight || at.left > innerWidth) return;
		measure(made, frame, on.pen);
		const density = Math.min(devicePixelRatio || 1, 3);
		const scale = Math.min(at.width, at.height) / Math.min(shape.width, shape.height);
		const pulled = reach * scale / 2;
		const frost = blur * scale;
		const margin = Math.ceil(pulled * (1 + .2 * dispersion)) + 1;
		const finished = getComputedStyle(glass);
		const tint = finished.backgroundColor;
		const { gain, saturation } = finishOf(finished);
		const from = made.from;
		const key = [
			(at.x - from.x).toFixed(2),
			(at.y - from.y).toFixed(2),
			at.width.toFixed(2),
			at.height.toFixed(2),
			density,
			pulled,
			dispersion,
			frost,
			tint,
			gain,
			saturation,
			fieldKey,
			made.key
		].join("|");
		if (key === last) return;
		last = key;
		const { gl, pen } = on;
		let under;
		let span;
		let origin;
		let finer = 1;
		const whole = paintWhole(on, made, density);
		if (whole) {
			under = whole.texture;
			span = [whole.across, whole.down];
			origin = [(at.x - from.x) * whole.density, (at.y - from.y) * whole.density];
			finer = whole.density / density;
		} else {
			const across = Math.ceil((at.width + 2 * margin) * density);
			const down = Math.ceil((at.height + 2 * margin) * density);
			const near = new DOMRect(at.x - margin, at.y - margin, at.width + 2 * margin, at.height + 2 * margin);
			if (!paintInto(on, made, on.under, near.x, near.y, density, across, down, near)) return;
			under = on.under;
			span = [across, down];
			origin = [margin * density, margin * density];
		}
		const width = Math.round(at.width * density);
		const height = Math.round(at.height * density);
		if (on.canvas.width < width || on.canvas.height < height) {
			on.canvas.width = Math.max(on.canvas.width, width);
			on.canvas.height = Math.max(on.canvas.height, height);
		}
		const sized = `${width}|${height}`;
		let steps = on.drawn.get(sized);
		if (!steps) {
			if (on.drawn.size >= 16) {
				for (const set of on.drawn.values()) for (const each of set) gl.deleteTexture(each);
				on.drawn.clear();
			}
			steps = [
				texture(gl),
				texture(gl),
				texture(gl)
			];
			for (const each of steps) {
				gl.bindTexture(gl.TEXTURE_2D, each);
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			}
			on.drawn.set(sized, steps);
		}
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, pull(on));
		gl.activeTexture(gl.TEXTURE0);
		gl.viewport(0, 0, width, height);
		gl.scissor(0, 0, width, height);
		gl.bindFramebuffer(gl.FRAMEBUFFER, on.frame);
		let seen = under;
		const into = (step, target) => {
			gl.useProgram(step.program);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
			gl.bindTexture(gl.TEXTURE_2D, seen);
			seen = target;
			return step.at;
		};
		const bent = into(on.bend, steps[0]);
		gl.uniform2f(bent.size, width, height);
		gl.uniform2f(bent.window, ...span);
		gl.uniform2f(bent.origin, ...origin);
		gl.uniform1f(bent.scale, finer);
		gl.uniform1f(bent.reach, pulled * density);
		gl.uniform1f(bent.split, dispersion);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		const deviation = frost * density;
		if (deviation >= .2) {
			gl.uniform2f(into(on.soften, steps[1]).stride, deviation / width, 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			gl.uniform2f(into(on.soften, steps[2]).stride, 0, deviation / height);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.useProgram(on.finish.program);
		gl.bindTexture(gl.TEXTURE_2D, seen);
		gl.uniform1f(on.finish.at.saturation, saturation);
		gl.uniform1f(on.finish.at.gain, gain);
		gl.uniform4f(on.finish.at.tint, ...parse(pen, tint));
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		} else to.clearRect(0, 0, width, height);
		to.drawImage(on.canvas, 0, on.canvas.height - height, width, height, 0, 0, width, height);
	} };
	const lens = {
		setActive(next) {
			if (next === active) return;
			active = next;
			if (active) {
				read();
				glass.prepend(layer);
				glass.setAttribute("data-drawn", "");
				made.lenses.add(drawn);
				lenses.add(drawn);
				drawn.draw(frames);
				ticking ||= requestAnimationFrame(tick);
			} else {
				layer.remove();
				glass.removeAttribute("data-drawn");
				made.lenses.delete(drawn);
				lenses.delete(drawn);
			}
		},
		update() {},
		refit() {
			if (active) read();
		},
		destroy() {
			lens.setActive(false);
			if (field && fieldOf && fieldOf === shared) fieldOf.gl.deleteTexture(field);
			field = null;
			if (made.lenses.size) return;
			made.stop();
			scenes.delete(content);
		}
	};
	return lens;
}
// src/internal/refraction.ts
const GLASS = {
	strength: 2,
	strengthProperty: "--lg-glass-bend",
	dispersion: .6,
	dispersionProperty: "--lg-glass-dispersion",
	depth: .3,
	maxDepth: 36,
	dome: 0,
	splay: 1,
	relative: true,
	bezel: true,
	paintsLight: true
};
const clamp$4 = (value, min, max) => Math.min(max, Math.max(min, value));
const RIM_WIDTH = 1.22;
const EDGE_WIDTH = .5;
/** The rim's light, white, over its edge line, at `density` pixels to the px. */
function rimMap({ width, height, radius }, shine, density, edge = [
	0,
	0,
	0,
	0
]) {
	const columns = Math.max(1, Math.round(width * density));
	const rows = Math.max(1, Math.round(height * density));
	const data = new Uint8ClampedArray(columns * rows * 4);
	const halfWidth = width / 2;
	const halfHeight = height / 2;
	const corner = clamp$4(radius, 0, Math.min(halfWidth, halfHeight));
	const half = .5 / density;
	const band = 2 * RIM_WIDTH + 2 / density;
	for (let row = 0; row < rows; row++) {
		const y = (row + .5) / rows * height - halfHeight;
		const down = halfHeight - Math.abs(y);
		const inner = down > band ? halfWidth - Math.max(band, down < corner ? corner : 0) : 0;
		const from = inner > 0 ? Math.ceil((halfWidth - inner) / width * columns) : columns;
		const to = columns - from;
		for (let column = 0; column < columns; column++) {
			if (column === from && to > from) column = to;
			const x = (column + .5) / columns * width - halfWidth;
			const depth = -distance(x, y, halfWidth, halfHeight, corner);
			if (depth < -half || depth > 2 * RIM_WIDTH) continue;
			const qx = Math.abs(x) - halfWidth + corner;
			const qy = Math.abs(y) - halfHeight + corner;
			let nx = 0;
			let ny = 0;
			if (qx > 0 && qy > 0) {
				const length = Math.hypot(qx, qy);
				nx = Math.sign(x) * qx / length;
				ny = Math.sign(y) * qy / length;
			} else if (qx > qy) nx = Math.sign(x);
			else ny = Math.sign(y);
			const facing = Math.abs(nx + ny);
			const along = Math.max(0, depth) / (RIM_WIDTH * Math.sqrt(Math.max(1, facing)));
			const cover = clamp$4((depth + half) * density, 0, 1);
			const lined = clamp$4((Math.min(EDGE_WIDTH, depth + half) - Math.max(0, depth - half)) * density, 0, 1);
			const light = along < 1 ? shine * Math.min(1, facing) ** 1.5 * (1 - along ** 1.5) * cover : 0;
			const line = edge[3] * lined * (1 - light);
			const alpha = light + line;
			if (alpha <= 0) continue;
			const i = (row * columns + column) * 4;
			for (let channel = 0; channel < 3; channel++) data[i + channel] = Math.round((255 * light + edge[channel] * line) / alpha);
			data[i + 3] = Math.round(255 * alpha);
		}
	}
	return {
		columns,
		rows,
		data
	};
}
function parseColour(context, colour) {
	context.fillStyle = "#0000";
	context.fillStyle = colour;
	const value = String(context.fillStyle);
	if (value.startsWith("#")) {
		const [r, g, b] = [
			1,
			3,
			5
		].map((at) => parseInt(value.slice(at, at + 2), 16));
		return [
			r,
			g,
			b,
			1
		];
	}
	const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
	return [
		r,
		g,
		b,
		a
	];
}
const GLOW = .31;
const GLOW_FALL = 2.1;
const GLOW_REACH = 7;
/** The light of a rim lit along its top and bottom, white, at `density` pixels to the px. */
function alongRimMap({ width, height, radius }, shine, density) {
	const columns = Math.max(1, Math.round(width * density));
	const rows = Math.max(1, Math.round(height * density));
	const data = new Uint8ClampedArray(columns * rows * 4);
	const halfWidth = width / 2;
	const halfHeight = height / 2;
	const corner = clamp$4(radius, 0, Math.min(halfWidth, halfHeight));
	const half = .5 / density;
	const band = GLOW_REACH + 2 / density;
	for (let row = 0; row < rows; row++) {
		const y = (row + .5) / rows * height - halfHeight;
		if (halfHeight - Math.abs(y) > band) continue;
		for (let column = 0; column < columns; column++) {
			const x = (column + .5) / columns * width - halfWidth;
			const depth = -distance(x, y, halfWidth, halfHeight, corner);
			if (depth < -half || depth > GLOW_REACH) continue;
			const qx = Math.abs(x) - halfWidth + corner;
			const qy = Math.abs(y) - halfHeight + corner;
			const facing = qx > 0 && qy > 0 ? qy / Math.hypot(qx, qy) : qx > qy ? 0 : 1;
			if (facing <= 0) continue;
			const inside = Math.max(0, depth);
			const along = inside / RIM_WIDTH;
			const line = along < 1 ? 1 - along ** 1.5 : 0;
			const glow = GLOW * Math.exp(-inside / GLOW_FALL) * (1 - inside / GLOW_REACH);
			const alpha = shine * facing ** 3 * Math.max(line, glow) * clamp$4((depth + half) * density, 0, 1);
			if (alpha <= 0) continue;
			const i = (row * columns + column) * 4;
			data[i] = data[i + 1] = data[i + 2] = 255;
			data[i + 3] = Math.round(255 * alpha);
		}
	}
	return {
		columns,
		rows,
		data
	};
}
const rims = /* @__PURE__ */ new Map();
let palette;
function rimPicture(shape, shine, edge, density) {
	const key = [
		shape.width,
		shape.height,
		shape.radius,
		shine,
		edge ?? "along",
		density
	].join("|");
	let url = rims.get(key);
	if (!url) {
		const { columns, rows, data } = edge ? rimMap(shape, shine, density, edge) : alongRimMap(shape, shine, density);
		const canvas = document.createElement("canvas");
		canvas.width = columns;
		canvas.height = rows;
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) return;
		const image = context.createImageData(columns, rows);
		image.data.set(data);
		context.putImageData(image, 0, 0);
		url = canvas.toDataURL();
		rims.set(key, url);
	}
	return url;
}
const PAST = 3;
const BETWEEN = 2;
function slicedRim(shape, shine, edge, density) {
	const corner = clamp$4(shape.radius, 0, Math.min(shape.width, shape.height) / 2);
	const most = 2 * (corner + (edge ? PAST : GLOW_REACH)) + BETWEEN;
	const wide = shape.width > most;
	const tall = shape.height > most;
	if (!wide && !tall) return rimPicture(shape, shine, edge, density);
	const tile = {
		width: wide ? Math.ceil(most) : shape.width,
		height: tall ? Math.ceil(most) : shape.height,
		radius: corner
	};
	const picture = rimPicture(tile, shine, edge, density);
	if (!picture) return;
	const along = (size, tiled, stretched) => {
		const end = stretched ? (tiled - BETWEEN) / 2 : size / 2;
		const pieces = [[
			0,
			end,
			0,
			end
		], [
			size - end,
			end,
			tiled - end,
			end
		]];
		if (stretched) pieces.push([
			end,
			size - 2 * end,
			end,
			BETWEEN
		]);
		return pieces;
	};
	let pieces = "";
	for (const [x, width, fromX, ofX] of along(shape.width, tile.width, wide)) for (const [y, height, fromY, ofY] of along(shape.height, tile.height, tall)) pieces += `<svg x='${x}' y='${y}' width='${width}' height='${height}' viewBox='${fromX} ${fromY} ${ofX} ${ofY}' preserveAspectRatio='none'><use href='#tile'/></svg>`;
	return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${shape.width}' height='${shape.height}'><defs><image id='tile' width='${tile.width}' height='${tile.height}' preserveAspectRatio='none' href='${picture}'/></defs>${pieces}</svg>`);
}
const loaded = /* @__PURE__ */ new Map();
const awaited = /* @__PURE__ */ new WeakMap();
const KEPT = 96;
function swapRim(element, url) {
	const swap = () => {
		if (awaited.get(element) !== url) return;
		awaited.delete(element);
		if (element.hasAttribute("data-rim")) element.style.setProperty("--lg-rim", `url("${url}")`);
	};
	awaited.set(element, url);
	if (element.style.getPropertyValue("--lg-rim") === `url("${url}")`) return swap();
	let picture = loaded.get(url);
	loaded.delete(url);
	loaded.set(url, picture ??= Object.assign(new Image(), { src: url }));
	if (loaded.size > KEPT) loaded.delete(loaded.keys().next().value);
	if (picture.complete) return swap();
	(picture.decode?.() ?? Promise.reject()).then(swap, swap);
}
function paintRim(element, moving = false, kept = false) {
	const style = getComputedStyle(element);
	const shape = shapeOf(element, style);
	palette ??= document.createElement("canvas").getContext("2d");
	if (!shape || !palette) return;
	const tuned = parseFloat(style.getPropertyValue("--lg-rim-shine"));
	const shine = Number.isFinite(tuned) ? clamp$4(tuned, 0, 1) : .13;
	const edge = style.getPropertyValue("--lg-rim-lit").trim() === "along" ? null : parseColour(palette, style.getPropertyValue("--lg-edge").trim() || "transparent");
	const url = (moving ? slicedRim : rimPicture)(shape, shine, edge, Math.min(devicePixelRatio || 1, 3));
	if (!url) return;
	if (kept && element.hasAttribute("data-rim") && !refractsBackdrop()) return swapRim(element, url);
	awaited.delete(element);
	element.style.setProperty("--lg-rim", `url("${url}")`);
	element.setAttribute("data-rim", "");
}
function rimless(element) {
	if (!element.hasAttribute("data-rim")) paintRim(element);
}
const PAINTED = /color$|^fill$|^stroke$|shadow$/;
const OURS = "[class^=\"lg-\"], [class*=\" lg-\"]";
function together() {
	for (const animation of document.getAnimations?.() ?? []) {
		const property = animation.transitionProperty;
		if (!property || !PAINTED.test(property)) continue;
		if ((animation.effect?.target)?.closest(OURS)) animation.finish();
	}
}
const repaints = /* @__PURE__ */ new Set();
let unwatch;
function onThemeChange(repaint) {
	repaints.add(repaint);
	if (!unwatch) {
		const run = () => {
			together();
			repaints.forEach((each) => each());
		};
		const observer = new MutationObserver(run);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-theme"],
			subtree: true
		});
		const scheme = matchMedia("(prefers-color-scheme: dark)");
		scheme.addEventListener?.("change", run);
		unwatch = () => {
			observer.disconnect();
			scheme.removeEventListener?.("change", run);
		};
	}
	return () => {
		repaints.delete(repaint);
		if (repaints.size) return;
		unwatch?.();
		unwatch = void 0;
	};
}
const SPARE = 100;
const BURST = 1e3;
const STILL = 120;
let burst = -Infinity;
let spent = 0;
const arriving = (element) => !!element.closest("dialog, [popover], .lg-menu-card, .lg-combobox-card");
function onScreen(element) {
	const box = element.getBoundingClientRect();
	return !(!box.width || !box.height || box.bottom <= 0 || box.right <= 0 || box.top >= innerHeight || box.left >= innerWidth);
}
function refitting(element, fit, properties, sized, resized, patient = false, early = false) {
	let cancel;
	let fitted = false;
	let seen = false;
	const first = () => {
		fitted = true;
		fit();
	};
	const onceStill = (then) => {
		const still = setTimeout(() => {
			cancel = whenIdle(then);
		}, STILL);
		cancel = () => clearTimeout(still);
	};
	const observer = new ResizeObserver(() => {
		sized?.();
		if (!fitted && seen && !patient) return;
		cancel?.();
		if (fitted && resized) {
			resized();
			return onceStill(fit);
		}
		const now = performance.now();
		if (now - burst > BURST) {
			burst = now;
			spent = 0;
		}
		const opening = !fitted && arriving(element);
		if (!fitted && (early || !opening && spent < SPARE) && onScreen(element)) {
			cancel = void 0;
			fitted = true;
			fit();
			spent += performance.now() - now;
			return;
		}
		if (!fitted && patient && (seen || opening)) return onceStill(first);
		seen = true;
		cancel = whenIdle(first);
	});
	observer.observe(element);
	return {
		refit: () => {
			if (fitted) fit();
		},
		stop: () => {
			cancel?.();
			observer.disconnect();
			for (const name of properties) element.style.removeProperty(name);
		}
	};
}
const NONE = {
	refit() {},
	stop() {}
};
/** Only Chromium applies SVG filters to the live backdrop. */
const refractsBackdrop = () => /Chrom(?:e|ium)\//.test(navigator.userAgent);
const MARK = "data-glisse-backdrop";
let boxes = null;
function parts(text, at) {
	const found = [];
	let depth = 0;
	let from = 0;
	for (let to = 0; to <= text.length; to++) {
		const next = text[to] ?? "";
		if (next === "(") depth++;
		else if (next === ")") depth--;
		else if (to < text.length && (depth || !at.test(next))) continue;
		else {
			if (to > from) found.push(text.slice(from, to));
			from = to + 1;
		}
	}
	return found;
}
function measured(length = "", whole) {
	const terms = parts(length, /\s/);
	if (terms.length > 1) {
		let sum = 0;
		let sign = 1;
		for (const term of terms) if (term === "+" || term === "-") sign = term === "-" ? -1 : 1;
		else sum += sign * measured(term, whole);
		return sum;
	}
	const [, pick, among] = /^(calc|min|max|clamp|)\((.*)\)$/.exec(length) ?? [];
	if (among === void 0) {
		const [, value, unit] = /^(-?[\d.]+(?:e[+-]?\d+)?)(px|%)$/.exec(length) ?? [];
		return unit ? +value * (unit === "%" ? whole / 100 : 1) : NaN;
	}
	if (!pick || pick === "calc") return measured(among, whole);
	const [first = NaN, ...rest] = parts(among, /,/).map((each) => measured(each.trim(), whole));
	return pick === "clamp" ? Math.max(first, Math.min(rest[0] ?? NaN, rest[1] ?? NaN)) : Math[pick](first, ...rest);
}
const lengths = (shape) => parts(shape, /[\s,]/);
function insets(path, wide, tall) {
	const [, shape, within = ""] = /^(inset|circle|ellipse|polygon)\((.*)\)/.exec(path) ?? [];
	let cut = [];
	if (shape === "inset") {
		const [top = "0px", right = top, bottom = top, left = right] = lengths(within.split(/\s+round\s/)[0]);
		cut = [
			measured(top, tall),
			measured(right, wide),
			measured(bottom, tall),
			measured(left, wide)
		];
	} else if (shape === "polygon") {
		const points = lengths(within.replace(/^(?:nonzero|evenodd),/, ""));
		const xs = points.filter((_, index) => index % 2 === 0).map((x) => measured(x, wide));
		const ys = points.filter((_, index) => index % 2).map((y) => measured(y, tall));
		cut = [
			Math.min(...ys),
			wide - Math.max(...xs),
			tall - Math.max(...ys),
			Math.min(...xs)
		];
	} else if (shape) {
		const [radii = "", at = "50% 50%"] = within.split(/\s*\bat\s+/);
		const [x = NaN, y = NaN] = lengths(at).map((length, index) => measured(length, index ? tall : wide));
		const [rx = NaN, ry = rx] = shape === "circle" ? [measured(lengths(radii)[0], Math.hypot(wide, tall) / Math.SQRT2)] : lengths(radii).map((length, index) => measured(length, index ? tall : wide));
		cut = [
			y - ry,
			wide - x - rx,
			tall - y - ry,
			x - rx
		];
	}
	return [
		0,
		1,
		2,
		3
	].map((side) => Math.max(0, cut[side]) || 0);
}
function upright(node) {
	let [a, b, c, d] = [
		1,
		0,
		0,
		1
	];
	for (; node; node = node.parentElement) {
		const { transform = "", rotate = "", scale = "" } = getComputedStyle(node);
		const matrix = transform.slice(transform.indexOf("(") + 1).split(",").map(parseFloat);
		let [p = 1, q = 0, r = 0, s = 1] = transform.startsWith("matrix3d") ? [
			matrix[0],
			matrix[1],
			matrix[4],
			matrix[5]
		] : transform.startsWith("matrix") ? matrix : [];
		const [wide = 1, tall = wide] = scale.split(" ").map(parseFloat).filter(isFinite);
		[p, q, r, s] = [
			p * wide,
			q * tall,
			r * wide,
			s * tall
		];
		const [, by, unit] = /^(?:z |0 0 1 )?(-?[\d.]+(?:e[+-]?\d+)?)(deg|grad|rad|turn)$/.exec(rotate) ?? [];
		if (!unit && /\d*[1-9]/.test(rotate)) return false;
		const angle = +(by ?? 0) * Math.PI / {
			deg: 180,
			grad: 200,
			rad: Math.PI,
			turn: .5
		}[unit ?? "deg"];
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		[p, q, r, s] = [
			cos * p - sin * q,
			sin * p + cos * q,
			cos * r - sin * s,
			sin * r + cos * s
		];
		[a, b, c, d] = [
			p * a + r * b,
			q * a + s * b,
			p * c + r * d,
			q * c + s * d
		];
	}
	return a > Math.abs(b) && d > Math.abs(c);
}
const REPLACED = /^(img|video|canvas|svg)$/i;
function visibleBox(element) {
	const kept = boxes?.get(element);
	if (kept) return kept;
	let { left, top, right, bottom } = element.getBoundingClientRect();
	for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
		const style = getComputedStyle(node);
		const cut = style.clipPath && style.clipPath !== "none" ? style.clipPath : "";
		const kept = node === element ? "" : `${style.overflow} ${style.overflowX} ${style.overflowY} ${style.contain} ${style.contentVisibility}`;
		const undrawn = style.contentVisibility === "hidden" && (node !== element || REPLACED.test(node.tagName));
		if (!cut && !undrawn && !/hidden|clip|auto|scroll|paint|strict|content/.test(kept)) continue;
		if (undrawn) right = left;
		const clip = node.getBoundingClientRect();
		const wide = node.offsetWidth || clip.width;
		const tall = node.offsetHeight || clip.height;
		let sides = insets(cut, wide, tall);
		if (sides.some(Boolean) && !upright(node)) sides = [
			0,
			0,
			0,
			0
		];
		const [above, after, below, before] = sides.map((side, index) => side * ((index % 2 ? clip.width / wide : clip.height / tall) || 1));
		left = Math.max(left, clip.left + before);
		top = Math.max(top, clip.top + above);
		right = Math.min(right, clip.right - after);
		bottom = Math.min(bottom, clip.bottom - below);
	}
	const box = new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
	boxes?.set(element, box);
	return box;
}
function standsWithin(box, candidate) {
	const other = visibleBox(candidate);
	return other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top && other.left <= box.left + 1 && other.right >= box.right - 1 && other.top <= box.top + 1 && other.bottom >= box.bottom - 1;
}
const extent = (element) => {
	const held = element.parentElement;
	return held?.hasAttribute("data-lg-extent") ? held : null;
};
function reach(element, box = element.getBoundingClientRect()) {
	const held = extent(element);
	if (!held) return box;
	const to = held.getBoundingClientRect();
	const left = Math.min(box.left, to.left);
	const top = Math.min(box.top, to.top);
	return new DOMRect(left, top, Math.max(box.right, to.right) - left, Math.max(box.bottom, to.bottom) - top);
}
/** The marked content behind the glass: the closest one whose visible part the glass stands within. */
function findBackdrop(element) {
	const box = reach(element);
	const behind = (candidate) => !candidate.contains(element) && !element.contains(candidate) && !(candidate instanceof SVGElement && candidate.ownerSVGElement) && standsWithin(box, candidate);
	for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
		const found = [...node.querySelectorAll(`[${MARK}]`)].find(behind);
		if (found) return found;
	}
	return null;
}
const standing = /* @__PURE__ */ new Set();
let asking = 0;
function ask() {
	boxes = /* @__PURE__ */ new Map();
	for (const still of [...standing]) still();
	boxes = null;
	cancelAnimationFrame(asking);
	asking = standing.size ? requestAnimationFrame(ask) : 0;
}
function onMoved(still) {
	standing.add(still);
	asking ||= requestAnimationFrame(ask);
	return () => {
		standing.delete(still);
		if (standing.size) return;
		cancelAnimationFrame(asking);
		asking = 0;
	};
}
const finders = /* @__PURE__ */ new Set();
let watcher;
let sizes;
const sized = /* @__PURE__ */ new Map();
let finding = 0;
let settling;
const marked = (nodes) => [...nodes].some((node) => node instanceof Element && (node.hasAttribute(MARK) || !!node.querySelector(`[${MARK}]`)));
const sizeOf = (content) => {
	if (content.offsetWidth !== void 0) return `${content.offsetWidth} ${content.offsetHeight}`;
	const { width, height } = content.getBoundingClientRect();
	return `${width} ${height}`;
};
const tell = () => {
	for (const find of [...finders]) find();
};
function watchSizes() {
	for (const content of [...sized.keys()]) {
		if (content.isConnected && content.hasAttribute(MARK)) continue;
		sizes.unobserve(content);
		sized.delete(content);
	}
	for (const content of document.querySelectorAll(`[${MARK}]`)) {
		if (sized.has(content) || content instanceof SVGElement && content.ownerSVGElement) continue;
		sized.set(content, sizeOf(content));
		sizes.observe(content);
	}
}
function onBackdropChange(found) {
	if (!watcher) {
		watcher = new MutationObserver((records) => {
			if (finding || !records.some((record) => record.type === "attributes" || marked(record.addedNodes) || marked(record.removedNodes))) return;
			finding = requestAnimationFrame(() => {
				finding = 0;
				watchSizes();
				tell();
			});
		});
		watcher.observe(document.documentElement, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [MARK]
		});
		sizes = new ResizeObserver(() => {
			let changed = false;
			for (const [content, was] of sized) {
				const now = sizeOf(content);
				if (now === was) continue;
				sized.set(content, now);
				changed = true;
			}
			if (!changed) return;
			clearTimeout(settling);
			settling = setTimeout(tell, STILL);
		});
		watchSizes();
	}
	finders.add(found);
	return () => {
		finders.delete(found);
		if (finders.size) return;
		watcher?.disconnect();
		watcher = void 0;
		sizes?.disconnect();
		sizes = void 0;
		sized.clear();
		cancelAnimationFrame(finding);
		clearTimeout(settling);
		finding = 0;
	};
}
const followed = /* @__PURE__ */ new Map();
let following = 0;
function follow() {
	for (const lenses of followed.values()) lenses.values().next().value?.update();
	following = followed.size ? requestAnimationFrame(follow) : 0;
}
function bend(element, source) {
	const whole = drawsWhole(source);
	whole || drawsLens();
	const filter = () => {
		const made = createLens(element, source, GLASS);
		let lenses = followed.get(source);
		if (!lenses) followed.set(source, lenses = /* @__PURE__ */ new Set());
		lenses.add(made);
		following ||= requestAnimationFrame(follow);
		return {
			setActive: made.setActive,
			update: made.update,
			refit: made.refit,
			destroy() {
				const lenses = followed.get(source);
				lenses?.delete(made);
				if (lenses && !lenses.size) followed.delete(source);
				made.destroy();
			}
		};
	};
	const plain = () => drawsLens() ? createDrawnLens(element, source, GLASS) : filter();
	const lens = whole ? createOpticLens(element, source, GLASS, { instead: plain }) : plain();
	let started = false;
	if (whole && element.offsetWidth) {
		started = true;
		lens.setActive(true);
	}
	const fitting = refitting(element, () => {
		paintRim(element);
		if (started) return lens.refit();
		started = true;
		lens.setActive(true);
	}, ["--lg-rim"], () => rimless(element), () => paintRim(element, true));
	return {
		refit: fitting.refit,
		stop: () => {
			fitting.stop();
			lens.destroy();
		}
	};
}
const VAST = 8e4;
/**
* Bends what's behind the element. Content marked `data-glisse-backdrop`
* behind it is bent in every browser: filtered with the glass's lens placed
* where the glass stands, or in WebKit drawn bent by the glass. Over anything else, Chromium filters the live
* backdrop with the same lens, and other browsers keep the frost and the lit
* rim. `selection` is the tab bar's lifted lens, whose own bend is below;
* with `bendsBackdrop` false it only takes its rims, and bends its backdrop
* itself.
*
* The glass reads its settings (--lg-glass-bend, --lg-glass-dispersion,
* --lg-rim-shine) when it fits, and again each time it renders, so settings
* set from React, on it or above it, take effect at once.
*
* Plain glass with `bendsBackdrop` false only frosts what's behind it, as
* glass too large to bend does (see VAST).
*/
/**
* The glass this stands on, if it's inside one. Glass on glass has the glass under it behind it, not the page: it's
* a faint layer on that (see styles.css), as a control in a panel is on a Mac. What opens over the page from inside
* glass, as a menu's card, isn't on it.
*/
function glassUnder(element) {
	for (let at = element.parentElement; at; at = at.parentElement) {
		if (at.classList.contains("lg-glass")) return at;
		if (at.hasAttribute("popover") || at.matches("dialog, .lg-menu-card, .lg-combobox-card, .lg-context-menu-card")) return null;
	}
	return null;
}
/**
 * Bends and frosts what is behind `element` (the body of glisse's `useRefraction`). Call it once the element is
 * in the page; call `.refit()` after the element's content or size changes; call `.destroy()` on unmount.
 */
function attachRefraction(element, selection = false, bendsBackdrop = true) {
	const refit = { current: null };
	if (!element) return { refit() {}, destroy() {} };

		if (selection) fitSelection(element, bendsBackdrop && refractsBackdrop());
	else {
		element.toggleAttribute("data-within", !!glassUnder(element));
		paintRim(element);
	}
	const destroy = (() => {
		if (selection) return refractSelection(element, bendsBackdrop);
		let across = 0;
		let down = 0;
		const whole = extent(element) ?? element;
		const over = (source) => source ? bend(element, source) : refitting(element, () => {
			paintRim(element);
			if (bendsBackdrop && refractsBackdrop() && whole.offsetWidth * whole.offsetHeight <= VAST) {
				fitBackdropLens(element, GLASS, whole);
				across = whole.offsetWidth;
				down = whole.offsetHeight;
			} else {
				element.style.removeProperty("--lg-filter");
				across = down = 0;
			}
		}, ["--lg-filter", "--lg-rim"], () => rimless(element), () => {
			paintRim(element, true);
			if (across && (element.offsetWidth > across + 1 || element.offsetHeight > down + 1)) {
				element.style.removeProperty("--lg-filter");
				across = down = 0;
			}
		}, true, whole !== element);
		const behind = () => bendsBackdrop && !element.hasAttribute("data-within") && !element.closest("dialog[data-over]") ? findBackdrop(element) : null;
		let source = null;
		let left = null;
		let fitting = NONE;
		let bare = false;
		let stopStanding;
		let stood = [];
		const still = () => {
			const content = source ?? left;
			const box = reach(element);
			const from = visibleBox(content);
			const now = [
				box.x,
				box.y,
				box.width,
				box.height,
				from.x,
				from.y,
				from.width,
				from.height
			];
			if (now.every((value, index) => value === stood[index])) return;
			stood = now;
			if (!source && !content.getClientRects().length) return void (left = null, hold(null));
			if (standsWithin(box, content) !== !!source) find();
		};
		const hold = (next) => {
			if (source) grown.unobserve(source);
			left = next ? null : source ?? left;
			if (!left?.isConnected) left = null;
			source = next;
			if (source) grown.observe(source);
			stood = [];
			if (!(source ?? left)) stopStanding = void stopStanding?.();
			else stopStanding ??= onMoved(still);
		};
		const find = () => {
			const found = behind();
			if (found === source && !bare) return void (left && !left.isConnected && hold(source));
			bare = false;
			fitting.stop();
			hold(found);
			fitting = over(found);
			paintRim(element);
		};
		const laid = element.getBoundingClientRect();
		let placed = false;
		let looking = 0;
		const grown = new ResizeObserver(() => {
			const box = element.getBoundingClientRect();
			const moved = !placed && !source && (box.left !== laid.left || box.top !== laid.top || box.width !== laid.width || box.height !== laid.height);
			if (moved) placed = true;
			if (source && !standsWithin(reach(element, box), source)) {
				fitting.stop();
				fitting = NONE;
				hold(null);
				bare = true;
				paintRim(element);
			}
			if (moved || bare) {
				cancelAnimationFrame(looking);
				looking = requestAnimationFrame(find);
			}
		});
		hold(behind());
		fitting = over(source);
		refit.current = () => fitting.refit();
		grown.observe(element);
		const stopWatching = onThemeChange(() => paintRim(element, false, true));
		const stopFinding = onBackdropChange(find);
		return () => {
			refit.current = null;
			grown.disconnect();
			cancelAnimationFrame(looking);
			stopWatching();
			stopFinding();
			stopStanding?.();
			fitting.stop();
			element.removeAttribute("data-rim");
		};
	})();
	return { refit: () => refit.current?.(), destroy: () => destroy?.() };
}
const SELECTION_PROPERTIES = [
	"--lg-filter",
	"--lg-rim",
	"--lg-rim-bright"
];
/**
* Keeps a lifted selection's rims, and with `bendsBackdrop` its bend of what's
* behind it, fitted to it as it grows. Returns a function that stops.
*/
function refractSelection(element, bendsBackdrop) {
	const properties = bendsBackdrop ? SELECTION_PROPERTIES : SELECTION_PROPERTIES.filter((name) => name !== "--lg-filter");
	const fit = () => fitSelection(element, bendsBackdrop && refractsBackdrop());
	return refitting(element, fit, properties, () => element.style.getPropertyValue("--lg-rim") || fit()).stop;
}
const selections = /* @__PURE__ */ new Map();
function profile(bezel, thickness) {
	const samples = /* @__PURE__ */ new Float32Array(128);
	let maximum = 0;
	for (let i = 0; i < samples.length; i++) {
		const t = Math.max(.001, i / (samples.length - 1));
		const surface = (1 - (1 - t) ** 4) ** .25;
		const incident = Math.atan((1 - t) ** 3 / surface ** 3);
		const refracted = Math.asin(Math.sin(incident) / 1.5);
		samples[i] = Math.tan(incident - refracted) * (thickness + surface * bezel);
		maximum = Math.max(maximum, samples[i]);
	}
	return {
		samples,
		maximum
	};
}
function selectionMaps(width, height, radius) {
	const density = Math.min(devicePixelRatio || 1, 2);
	const bezel = clamp$4(Math.min(width, height) * .12, 4, 10);
	const { samples, maximum } = profile(bezel, clamp$4(Math.min(width, height) * .2, 8, 24));
	const canvas = document.createElement("canvas");
	canvas.width = Math.ceil(width * density);
	canvas.height = Math.ceil(height * density);
	const context = canvas.getContext("2d", { willReadFrequently: true });
	const field = context.createImageData(canvas.width, canvas.height);
	const shine = context.createImageData(canvas.width, canvas.height);
	const bright = context.createImageData(canvas.width, canvas.height);
	for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
		const px = (x + .5) * width / canvas.width - width / 2;
		const py = (y + .5) * height / canvas.height - height / 2;
		const qx = Math.abs(px) - (width / 2 - radius);
		const qy = Math.abs(py) - (height / 2 - radius);
		const ox = Math.max(qx, 0);
		const oy = Math.max(qy, 0);
		const length = Math.hypot(ox, oy);
		const distance = radius - (length + Math.min(Math.max(qx, qy), 0));
		const nx = length > 0 ? ox / length * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
		const ny = length > 0 ? oy / length * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
		let shift = 0;
		if (distance >= 0 && distance < bezel) {
			const sample = distance / bezel * (samples.length - 1);
			const lower = Math.floor(sample);
			const a = samples[lower];
			shift = a + (samples[Math.min(lower + 1, samples.length - 1)] - a) * (sample - lower);
		}
		const i = (y * canvas.width + x) * 4;
		field.data[i] = Math.round(127.5 + nx * shift / maximum * 127.5);
		field.data[i + 1] = Math.round(127.5 + ny * shift / maximum * 127.5);
		field.data[i + 2] = 128;
		field.data[i + 3] = 255;
		const light = -(nx + ny) * Math.SQRT1_2;
		const glint = Math.max(light, 0) ** 3;
		const reflected = Math.max(-light, 0) ** 3;
		shine.data[i] = shine.data[i + 1] = shine.data[i + 2] = 255;
		let alpha = 0;
		if (distance >= 0) {
			const bands = [
				.18,
				.42,
				.66
			].map((centre) => Math.exp(-(((distance - centre) / .22) ** 2)));
			const peak = Math.max(...bands);
			alpha = peak * (.06 + .8 * glint + .35 * reflected) * .85;
			for (let channel = 0; channel < 3; channel++) shine.data[i + channel] = Math.round(255 * (.65 + .35 * (peak ? bands[channel] / peak : 0)));
			const wide = [
				.4,
				.5,
				.6
			].map((centre) => Math.exp(-(((distance - centre) / .4) ** 2)));
			const top = Math.max(...wide);
			for (let channel = 0; channel < 3; channel++) bright.data[i + channel] = Math.round(255 * (.85 + .15 * (top ? wide[channel] / top : 0)));
			bright.data[i + 3] = Math.round(clamp$4(top * (.55 + .3 * glint + .15 * reflected), 0, 1) * 255);
		}
		shine.data[i + 3] = Math.round(clamp$4(alpha, 0, 1) * 255);
	}
	context.putImageData(field, 0, 0);
	const displacement = canvas.toDataURL();
	context.putImageData(shine, 0, 0);
	const highlight = canvas.toDataURL();
	context.putImageData(bright, 0, 0);
	return {
		displacement,
		highlight,
		brightHighlight: canvas.toDataURL(),
		scale: maximum * 2
	};
}
function selectionLens(width, height, radius) {
	const key = [
		width,
		height,
		radius
	].join("-");
	const cached = selections.get(key);
	if (cached) return cached;
	const { displacement, highlight, brightHighlight, scale } = selectionMaps(width, height, radius);
	const id = `glisse-selection-${selections.size}`;
	const box = {
		x: 0,
		y: 0,
		width,
		height
	};
	const filter = svg("filter", {
		id,
		...box,
		filterUnits: "userSpaceOnUse",
		primitiveUnits: "userSpaceOnUse",
		"color-interpolation-filters": "sRGB"
	});
	filter.append(svg("feImage", {
		href: displacement,
		...box,
		preserveAspectRatio: "none",
		result: "field"
	}));
	for (const [name, factor, values] of [
		[
			"r",
			1.035,
			"1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"
		],
		[
			"g",
			1,
			"0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0"
		],
		[
			"b",
			.965,
			"0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0"
		]
	]) filter.append(svg("feDisplacementMap", {
		in: "SourceGraphic",
		in2: "field",
		scale: scale * factor,
		xChannelSelector: "R",
		yChannelSelector: "G",
		result: `${name}-ray`
	}), svg("feColorMatrix", {
		in: `${name}-ray`,
		type: "matrix",
		values,
		result: name
	}));
	filter.append(svg("feComposite", {
		in: "r",
		in2: "g",
		operator: "arithmetic",
		k2: 1,
		k3: 1,
		result: "rg"
	}), svg("feComposite", {
		in: "rg",
		in2: "b",
		operator: "arithmetic",
		k2: 1,
		k3: 1
	}));
	container().append(filter);
	const result = {
		filter: `url("#${id}")`,
		rim: `url("${highlight}")`,
		brightRim: `url("${brightHighlight}")`
	};
	selections.set(key, result);
	return result;
}
function fitSelection(element, filtered) {
	const width = element.offsetWidth;
	const height = element.offsetHeight;
	if (!width || !height) return;
	const corner = getComputedStyle(element).borderTopLeftRadius;
	const { filter, rim, brightRim } = selectionLens(width, height, Math.min(width / 2, height / 2, corner.endsWith("%") ? Math.min(width, height) * parseFloat(corner) / 100 : parseFloat(corner)));
	if (filtered) element.style.setProperty("--lg-filter", filter);
	element.style.setProperty("--lg-rim", rim);
	element.style.setProperty("--lg-rim-bright", brightRim);
}
const line = [];
let turn = null;
const pass = (from) => {
	if (turn !== from) return;
	turn = null;
	line.shift()?.();
};
const SETTLE$1 = 300;
const SETTLED = 2400;
const rehearsed = /* @__PURE__ */ new Map();
const marks = /* @__PURE__ */ new WeakMap();
let marking = 0;
/**
* The kind of control `control` is to rehearse as: those of one class and
* theme, with a lens as tall as `lens`, scaled alike by the page, over the
* same marked backdrop, are drawn alike.
*/
function kindOf(control, lens = control) {
	const behind = findBackdrop(control);
	if (behind && !marks.has(behind)) marks.set(behind, ++marking);
	const box = control.getBoundingClientRect();
	const scaled = (drawn, laid) => laid ? (drawn / laid).toFixed(1) : "1.0";
	return [
		control.className,
		control.dataset.variant ?? "",
		"destructive" in control.dataset ? "destructive" : "",
		"tint" in control.dataset ? control.style.getPropertyValue("--lg-tint") : "",
		control.closest("[data-theme]")?.dataset.theme ?? "",
		Math.round(lens.getBoundingClientRect().height),
		scaled(box.width, control.offsetWidth),
		scaled(box.height, control.offsetHeight),
		behind ? marks.get(behind) : 0
	].join("|");
}
/**
* Runs a rehearsal of a first lift while the page is idle (see segments.tsx),
* and again once what the lift is drawn over has changed and settled: the
* backdrop, the page's theme, or a hidden page being shown. `run` calls its
* argument when it's done, with whether it drew anything; `end` calls off one
* under way, and is also called when none is: it must do nothing then. It's
* left out while another control of the same `kind` has rehearsed. Given the
* `control`, one that wasn't laid out then is tried again once it is.
*/
function rehearsing(run, end, kind, control) {
	let cancel = () => {};
	let wait = 0;
	let settle = SETTLE$1;
	let changed = -Infinity;
	let settling = false;
	let stood = null;
	let running = false;
	const stand = (of) => {
		stood = of;
		rehearsed.set(of, (rehearsed.get(of) ?? 0) + 1);
	};
	const leave = () => {
		if (stood === null) return;
		const left = rehearsed.get(stood) - 1;
		if (left) rehearsed.set(stood, left);
		else rehearsed.delete(stood);
		stood = null;
	};
	const go = () => {
		turn = go;
		cancel = whenCalm(() => {
			const of = kind();
			if (rehearsed.has(of)) {
				stand(of);
				return pass(go);
			}
			running = true;
			run((drew) => {
				running = false;
				if (drew) stand(of);
				pass(go);
			});
		});
	};
	const queue = () => {
		settling = false;
		if (turn) line.push(go);
		else go();
	};
	const off = () => {
		running = false;
		clearTimeout(wait);
		cancel();
		end();
		const at = line.indexOf(go);
		if (at >= 0) line.splice(at, 1);
		pass(go);
	};
	const again = () => {
		off();
		leave();
		const now = performance.now();
		if (!settling) settle = now - changed > 4 * SETTLED ? SETTLE$1 : Math.min(settle * 2, SETTLED);
		changed = now;
		settling = true;
		wait = window.setTimeout(queue, settle);
	};
	const shown = () => document.hidden || again();
	document.addEventListener("visibilitychange", shown);
	const pressed = () => {
		if (!running) return;
		off();
		queue();
	};
	const stops = [
		onBackdropChange(again),
		onThemeChange(again),
		onPress(pressed)
	];
	queue();
	let stopped = false;
	const stop = () => {
		stopped = true;
		off();
		leave();
		document.removeEventListener("visibilitychange", shown);
		stops.forEach((stop) => stop());
	};
	const retry = () => {
		if (stopped || stood !== null || settling || turn === go || line.includes(go)) return;
		queue();
	};
	if (control && typeof ResizeObserver !== "undefined") {
		let was = !unseen(control);
		const laid = new ResizeObserver(() => {
			const now = !unseen(control);
			if (now && !was) retry();
			was = now;
		});
		laid.observe(control);
		stops.push(() => laid.disconnect());
	}
	return Object.assign(stop, { retry });
}
// src/internal/press.ts
const POINTER = {
	grow: 6,
	press: [417.6, 29.2],
	release: [230, 23.7]
};
const TOUCH = {
	grow: 15,
	press: [515, 27.3],
	release: [250, 11.8]
};
const STEPS$6 = 20;
/** A key's press shows for at least this long, in ms: Enter has done its work before the key is up. */
const HELD = 120;
/** `active` turns it off for glass that only sometimes answers a press. */
/** Glass's spring-y press (the body of glisse's `usePress`). Returns a function that stops it. */
function attachPress(el, active = true) {
	if (!el || !active) return () => {};
		const value = [
			1,
			1,
			0,
			0
		];
		const paint = () => {
			el.style.scale = `${value[0]} ${value[1]}`;
			el.style.translate = `${value[2]}px ${value[3]}px`;
		};
		const springs = value.map((initial, i) => createSpring(initial, ...POINTER.release, (next) => {
			value[i] = next;
			paint();
		}));
		let pointer = null;
		const target = (next, [stiffness, damping]) => {
			springs.forEach((spring, i) => {
				spring.tune(stiffness, damping);
				spring.set(next[i] ?? 0);
			});
		};
		const track = (event) => {
			if (!pointer) return;
			const { box, feel } = pointer;
			el.style.setProperty("--lg-x", `${(event.clientX - box.left) / box.width * 100}%`);
			el.style.setProperty("--lg-y", `${(event.clientY - box.top) / box.height * 100}%`);
			const { width, height } = box;
			const base = 1 + feel.grow / Math.max(width, height);
			const aspect = width / height;
			const dx = (event.clientX - pointer.x) / aspect;
			const dy = event.clientY - pointer.y;
			const length = Math.hypot(dx, dy);
			if (!length) return target([
				base,
				base,
				0,
				0
			], feel.press);
			const nx = dx / length;
			const ny = dy / length;
			const rubber = 1 - 1 / (1 + length / height / (5 * aspect));
			const stretch = 1 + 6 / height * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
			const horizontal = Math.abs(nx) > Math.abs(ny);
			target([
				base * (horizontal ? stretch : 1 / stretch),
				base * (horizontal ? 1 / stretch : stretch),
				nx * 8 * rubber,
				ny * 8 * rubber
			], feel.press);
		};
		const move = (event) => {
			if (event.pointerId === pointer?.id) track(event);
		};
		const end = (event) => {
			if (event && event.pointerId !== pointer?.id) return;
			const feel = pointer?.feel ?? POINTER;
			pointer = null;
			delete el.dataset.pressed;
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", end);
			window.removeEventListener("pointercancel", end);
			target([
				1,
				1,
				0,
				0
			], feel.release);
		};
		const down = (event) => {
			if (!event.isPrimary || event.button !== 0 || pointer || el.matches(":disabled, [aria-disabled='true']")) return;
			lift();
			pointer = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				box: el.getBoundingClientRect(),
				feel: event.pointerType === "mouse" ? POINTER : TOUCH
			};
			el.dataset.pressed = "";
			window.addEventListener("pointermove", move);
			window.addEventListener("pointerup", end);
			window.addEventListener("pointercancel", end);
			track(event);
		};
		let key = null;
		const lift = () => {
			if (!key) return;
			clearTimeout(key.timer);
			delete key.at.dataset.pressed;
			key = null;
			window.removeEventListener("keyup", keyUp);
			if (pointer) return;
			delete el.dataset.pressed;
			target([
				1,
				1,
				0,
				0
			], POINTER.release);
		};
		const keyUp = (event) => {
			if (!key || event && event.key !== key.key) return;
			clearTimeout(key.timer);
			key.timer = window.setTimeout(lift, Math.max(0, HELD - (performance.now() - key.since)));
		};
		const keyDown = (event) => {
			if (event.repeat || key || pointer || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.key !== "Enter" && event.key !== " ") return;
			const at = event.target.closest("button, a[href], [role='button']");
			if (!at || !el.contains(at) || at.matches(":disabled, [aria-disabled='true']") || event.key === " " && at.tagName === "A") return;
			const box = el.getBoundingClientRect();
			const middle = at.getBoundingClientRect();
			el.style.setProperty("--lg-x", `${(middle.left + middle.width / 2 - box.left) / box.width * 100}%`);
			el.style.setProperty("--lg-y", `${(middle.top + middle.height / 2 - box.top) / box.height * 100}%`);
			el.dataset.pressed = "";
			at.dataset.pressed = "";
			const grown = 1 + POINTER.grow / Math.max(box.width, box.height, 1);
			target([
				grown,
				grown,
				0,
				0
			], POINTER.press);
			key = {
				key: event.key,
				at,
				since: performance.now(),
				timer: 0
			};
			window.addEventListener("keyup", keyUp);
		};
		const reset = () => {
			end();
			lift();
		};
		let copy = null;
		let frame = 0;
		const call = () => {
			cancelAnimationFrame(frame);
			copy?.remove();
			copy = null;
		};
		const ready = rehearsing((done) => {
			if (quiet() || pointer || el.matches(":disabled") || unseen(el)) return done();
			const { width, height } = el.getBoundingClientRect();
			copy = understudy(el);
			copy.dataset.pressed = "";
			copy.style.setProperty("--lg-x", "50%");
			copy.style.setProperty("--lg-y", "50%");
			let step = 0;
			frame = requestAnimationFrame(function next() {
				if (!copy) return;
				if (step === STEPS$6) {
					call();
					return done(true);
				}
				const amount = ++step / STEPS$6;
				const grown = 1 + POINTER.grow / Math.max(width, height, 1) * Math.min(1, 2 * amount);
				const pull = Math.max(0, 2 * amount - 1);
				const stretch = 1 + 3 / Math.max(height, 1) * pull;
				copy.style.scale = `${grown * stretch} ${grown / stretch}`;
				copy.style.translate = `${4.5 * pull}px 0px`;
				frame = requestAnimationFrame(next);
			});
		}, call, () => `press|${kindOf(el)}`, el);
		const enabled = new MutationObserver(() => el.matches(":disabled") || ready.retry());
		enabled.observe(el, { attributeFilter: ["disabled"] });
		for (let set = el.closest("fieldset"); set; set = set.parentElement?.closest("fieldset") ?? null) enabled.observe(set, { attributeFilter: ["disabled"] });
		el.addEventListener("pointerdown", down);
		el.addEventListener("keydown", keyDown);
		el.addEventListener("focusout", keyUp);
		window.addEventListener("blur", reset);
		return () => {
			end();
			lift();
			ready();
			enabled.disconnect();
			springs.forEach((spring) => spring.stop());
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("keydown", keyDown);
			el.removeEventListener("focusout", keyUp);
			window.removeEventListener("blur", reset);
			el.style.removeProperty("scale");
			el.style.removeProperty("translate");
		};

}
insertStyles(styles_default);
/** A press is a click if it was held this long, or moved (used by the switch and segments). */
const held = (at, moved) => moved || performance.now() - at >= 150;
export {
	attachPress, attachRefraction, boxUnits, createBackdropLens, createLens, createOpticLens, createSpring, cx,
	drawsGlass, drawsWhole, findBackdrop, glassUnder, held, kindOf, liftAhead, onBackdropChange, onThemeChange,
	quiet, refractsBackdrop, rehearsing, springing, understudy, unseen, whenCalm, whenIdle, whenShown, within,
	insertStyles, onPress, refractSelection, container, svg
};
