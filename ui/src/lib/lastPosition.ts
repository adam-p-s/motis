type Source = 'map' | 'search';
type Fix = { lat: number; lon: number; at: number };

const fixes: Partial<Record<Source, Fix>> = {};

export const rememberPosition = (source: Source, lat: number, lon: number) => {
	fixes[source] = { lat, lon, at: Date.now() };
};

export const forgetPosition = (source: Source) => {
	delete fixes[source];
};

// Newest position from any running location feature, if recent enough
export const recentPosition = (maxAgeMs = 60000) => {
	const now = Date.now();
	return Object.values(fixes)
		.filter((f) => now - f.at <= maxAgeMs)
		.sort((a, b) => b.at - a.at)[0];
};
