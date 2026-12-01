// Lifted from glisse@1.0.1 (MIT, (c) Kelvin Zhang): what a dialog needs of the page.
let locks = 0;
let unlock = () => {};
/** Stops the page scrolling until the function it returns is called. */
function lock() {
	if (!locks++) {
		const root = document.documentElement;
		const body = document.body;
		const { overflow, paddingRight } = root.style;
		const gutter = window.innerWidth - root.clientWidth;
		const [left, top] = [window.scrollX, window.scrollY];
		root.style.overflow = "hidden";
		if (gutter > 0) root.style.paddingRight = `${parseFloat(getComputedStyle(root).paddingRight) + gutter}px`;
		const jumped = window.scrollX !== left || window.scrollY !== top;
		if (jumped) {
			body.scrollLeft = left;
			body.scrollTop = top;
		}
		unlock = () => {
			root.style.overflow = overflow;
			root.style.paddingRight = paddingRight;
			if (jumped) window.scrollTo({
				left,
				top,
				behavior: "instant"
			});
		};
	}
	return () => {
		if (!--locks) unlock();
	};
}
/** Shows a closed dialog where it can't be seen or reached, until the function it returns is called. */
function hide(root) {
	root.dataset.ahead = "";
	root.inert = true;
	root.setAttribute("aria-hidden", "true");
	return () => {
		delete root.dataset.ahead;
		root.inert = false;
		root.removeAttribute("aria-hidden");
	};
}
export { hide, lock };
