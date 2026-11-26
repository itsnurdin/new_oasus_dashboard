// happy-dom ships a partial Web Animations API; motion would use it and stall. Remove it so motion
// falls back to its own animation loop (reference repo setup).
if (typeof Element !== 'undefined' && 'animate' in Element.prototype) {
	Reflect.deleteProperty(Element.prototype, 'animate');
}
