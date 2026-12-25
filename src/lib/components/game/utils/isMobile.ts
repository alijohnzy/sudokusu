/** Whether to leave out the keys of a keyboard, which a phone or tablet does not have */
export const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
	navigator.userAgent
);
