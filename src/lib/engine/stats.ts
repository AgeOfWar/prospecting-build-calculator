import type {
	BuildLoadout,
	CalculatedStats,
	StatBreakdown,
	StatKey,
	StatMap,
	StatModifiers
} from '#lib/types/prospecting.ts';

export const MAX_RING_SLOTS = 8;

export const BOOST_ONLY_STAT_KEYS: ReadonlySet<StatKey> = new Set([
	'sellBoost',
	'sizeBoost',
	'modifierBoost'
]);

export function isBoostOnlyStat(key: StatKey): boolean {
	return BOOST_ONLY_STAT_KEYS.has(key);
}

export const ALL_STAT_KEYS: readonly StatKey[] = [
	'luck',
	'nightLuck',
	'capacity',
	'inventorySize',
	'shakeStrength',
	'shakeSpeed',
	'digStrength',
	'digSpeed',
	'toughness',
	'sellBoost',
	'sizeBoost',
	'modifierBoost',
	'walkSpeed',
	'jumpPower'
] as const;

export const STAT_LABELS: Record<StatKey, string> = {
	luck: 'Luck',
	nightLuck: 'Night Luck',
	capacity: 'Capacity',
	inventorySize: 'Inventory Size',
	shakeStrength: 'Shake Strength',
	shakeSpeed: 'Shake Speed',
	digStrength: 'Dig Strength',
	digSpeed: 'Dig Speed',
	toughness: 'Toughness',
	sellBoost: 'Sell Boost',
	sizeBoost: 'Size Boost',
	modifierBoost: 'Modifier Boost',
	walkSpeed: 'WalkSpeed',
	jumpPower: 'Jump Power'
};

/**
 * Computes a single Prospecting! stat using the wiki formula:
 * Final Stat = (Base + Flats) * (1 + Boosts)
 */
export function calculateFinalStat(base: number, flats: number, boosts: number): number {
	return (base + flats) * (1 + boosts);
}

function addStatMap(target: Record<StatKey, number>, source?: StatMap): void {
	if (!source) return;
	for (const key of ALL_STAT_KEYS) {
		const value = source[key];
		if (value !== undefined) {
			target[key] += value;
		}
	}
}

function applyModifiers(
	bases: Record<StatKey, number>,
	flats: Record<StatKey, number>,
	boosts: Record<StatKey, number>,
	multipliers: Record<StatKey, number>,
	modifiers?: StatModifiers
): void {
	if (!modifiers) return;
	addStatMap(bases, modifiers.base);
	addStatMap(flats, modifiers.flats);
	addStatMap(boosts, modifiers.boosts);
	if (modifiers.multipliers) {
		for (const key of ALL_STAT_KEYS) {
			const factor = modifiers.multipliers[key];
			if (factor !== undefined) {
				multipliers[key] *= factor;
			}
		}
	}
}

function createFilledMap(value: number): Record<StatKey, number> {
	return {
		luck: value,
		nightLuck: value,
		capacity: value,
		inventorySize: value,
		shakeStrength: value,
		shakeSpeed: value,
		digStrength: value,
		digSpeed: value,
		toughness: value,
		sellBoost: value,
		sizeBoost: value,
		modifierBoost: value,
		walkSpeed: value,
		jumpPower: value
	};
}

function createZeroMap(): Record<StatKey, number> {
	return createFilledMap(0);
}

/** Static percentage/stat passives innate to each Pan (applied to loadout boosts). */
export const PAN_STATIC_PASSIVE_MODIFIERS: Readonly<Record<string, StatModifiers>> = {
	'magnetic-pan': { boosts: { sizeBoost: 0.25 } },
	'meteoric-pan': { boosts: { modifierBoost: 0.25 } },
	'diamond-pan': { boosts: { modifierBoost: 0.1, sizeBoost: 0.1 } },
	'aurora-pan': { boosts: { modifierBoost: 0.25 } },
	'obsidian-pan': { boosts: { sizeBoost: 0.1 } },
	worldshaker: { boosts: { sizeBoost: 0.25 } },
	'dragonflame-pan': { boosts: { sizeBoost: -0.1 } },
	'fossilized-pan': { boosts: { modifierBoost: 0.5 } },
	'frostbite-pan': { boosts: { sizeBoost: 0.25 } },
	'lifetouched-pan': { boosts: { modifierBoost: 0.5 } },
	'abyssal-pan': { boosts: { sizeBoost: 0.2 } },
	'blightflow-pan': { boosts: { sizeBoost: 0.25 } },
	'nebula-pan': { boosts: { modifierBoost: 0.25, sizeBoost: 0.33, luck: 0.1 } },
	'pharaohs-pan': { boosts: { modifierBoost: 0.2, sellBoost: 0.4, sizeBoost: 0.4 } },
	'galactic-pan': { boosts: { sizeBoost: 0.25 } }
};

/** Static percentage/stat passives innate to each Shovel (applied to loadout boosts). */
export const SHOVEL_STATIC_PASSIVE_MODIFIERS: Readonly<Record<string, StatModifiers>> = {
	starcrusher: { boosts: { luck: 0.1 } }
};

export function getPanStaticPassiveModifiers(panId: string | null | undefined): StatModifiers | undefined {
	if (!panId) return undefined;
	return PAN_STATIC_PASSIVE_MODIFIERS[panId];
}

export function getShovelStaticPassiveModifiers(shovelId: string | null | undefined): StatModifiers | undefined {
	if (!shovelId) return undefined;
	return SHOVEL_STATIC_PASSIVE_MODIFIERS[shovelId];
}

export function hasGalacticVoidtornTool(
	panId: string | null | undefined,
	shovelId: string | null | undefined
): boolean {
	return panId === 'galactic-pan' || shovelId === 'galactic-shovel';
}

export interface DynamicToolPassiveBoosts {
	luck: number;
	capacity: number;
	digSpeed: number;
	shakeSpeed: number;
	digStrength: number;
	shakeStrength: number;
}

/**
 * Computes conditional tool passives that depend on set pairing, day/night, or active totems:
 * - Sun Blessing (Pharaoh's Pan + Pharaoh's Shovel): active during day or with Luminant Totem.
 *   1 piece = 50% charge (+100% Luck, +50% Dig/Shake Speed, +0% Capacity).
 *   2 pieces = 100% charge (+200% Luck, +100% Dig/Shake Speed, +40% Capacity).
 * - Astral Totem Resonance (Nebula Pan / Starcrusher): +25% Luck w/ Luck Totem,
 *   +25% Dig/Shake Strength w/ Strength Totem, +20% Capacity/Dig/Shake Speed w/ Luminant Totem per piece.
 */
export function getDynamicToolPassiveBoosts(
	panId: string | null | undefined,
	shovelId: string | null | undefined,
	isNight: boolean,
	hasLuckTotem: boolean,
	hasStrengthTotem: boolean,
	hasLuminantTotem: boolean
): DynamicToolPassiveBoosts {
	const out: DynamicToolPassiveBoosts = {
		luck: 0,
		capacity: 0,
		digSpeed: 0,
		shakeSpeed: 0,
		digStrength: 0,
		shakeStrength: 0
	};

	const sunPieces =
		(panId === 'pharaohs-pan' ? 1 : 0) + (shovelId === 'pharaohs-shovel' ? 1 : 0);
	if (sunPieces > 0 && (!isNight || hasLuminantTotem)) {
		if (sunPieces === 2) {
			out.luck += 2.0;
			out.digSpeed += 1.0;
			out.shakeSpeed += 1.0;
			out.capacity += 0.4;
		} else {
			out.luck += 1.0;
			out.digSpeed += 0.5;
			out.shakeSpeed += 0.5;
		}
	}

	const astralPieces = (panId === 'nebula-pan' ? 1 : 0) + (shovelId === 'starcrusher' ? 1 : 0);
	if (astralPieces > 0) {
		if (hasLuckTotem) {
			out.luck += 0.25 * astralPieces;
		}
		if (hasStrengthTotem) {
			out.digStrength += 0.25 * astralPieces;
			out.shakeStrength += 0.25 * astralPieces;
		}
		if (hasLuminantTotem) {
			out.capacity += 0.2 * astralPieces;
			out.digSpeed += 0.2 * astralPieces;
			out.shakeSpeed += 0.2 * astralPieces;
		}
	}

	return out;
}

/** Creates an empty loadout with 8 empty ring slots. */
export function createEmptyLoadout(): BuildLoadout {
	return {
		pan: null,
		panEnchant: null,
		panTrinket: null,
		shovel: null,
		shovelEnchant: null,
		necklace: null,
		charm: null,
		rings: Array.from({ length: MAX_RING_SLOTS }, () => null),
		runes: [],
		extraSources: []
	};
}

/** Panning locations on Caldera Island where the Volcanic Eruption event applies (1.5x ore size & 1.5x ores/pan). */
export const CALDERA_ISLAND_LOCATIONS: ReadonlySet<string> = new Set([
	'Volcanic Sands',
	'Volcanic Springs',
	'Windswept Beach',
	'The Magma Furnace',
	'Infernal Heart'
]);

/** Returns true if the given location name is on Caldera Island (eligible for Volcanic Eruption). */
export function isCalderaIslandLocation(locationName: string | null | undefined): boolean {
	if (!locationName) return false;
	return CALDERA_ISLAND_LOCATIONS.has(locationName);
}

export interface CalculateBuildStatsOptions {
	isNight?: boolean;
	solarMagnifier?: boolean;
	modifierSurge?: boolean;
	volcanicEruption?: boolean;
	/** Whether the build digs at 100% quality (manual Sandshaking or Mastered shovel enchant). Defaults to true when omitted. */
	hasFullDigQuality?: boolean;
}

/**
 * Average number of minerals obtained from a single full pan:
 * sqrt(Capacity) * (1.08 at 100% dig quality) * (1.5 during Volcanic Eruption).
 */
export function getAverageOresPerPan(
	capacity: number,
	hasFullDigQuality = true,
	volcanicEruption = false
): number {
	const cap = Math.max(0, Number(capacity) || 0);
	if (cap <= 0) return 0;
	const qualityMult = hasFullDigQuality ? 1.08 : 1.0;
	const eventMult = volcanicEruption ? 1.5 : 1.0;
	return Math.sqrt(cap) * qualityMult * eventMult;
}

/**
 * Embalmer's Salt Sell Boost bonus (decimal, e.g. 0.22 = +22%):
 * +0.25% per mineral obtained in an average pan, capped at +100% (1.0).
 */
export function getEmbalmersSaltSellBoost(
	capacity: number,
	hasFullDigQuality = true,
	volcanicEruption = false
): number {
	const ores = getAverageOresPerPan(capacity, hasFullDigQuality, volcanicEruption);
	return Math.min(1.0, 0.0025 * ores);
}

/** Aggregates base, flat, and percentage boost contributions across all equipped slots. */
export function calculateBuildStats(
	loadout: BuildLoadout,
	options?: CalculateBuildStatsOptions
): CalculatedStats {
	const isNight = Boolean(options?.isNight);
	const bases = createZeroMap();
	const flats = createZeroMap();
	const boosts = createZeroMap();
	const multipliers = createFilledMap(1);

	if (loadout.pan) {
		const panMultipliers = loadout.panEnchant?.modifiers.multipliers;
		addStatMap(bases, {
			luck: loadout.pan.stats.luck * (panMultipliers?.luck ?? 1),
			capacity: loadout.pan.stats.capacity * (panMultipliers?.capacity ?? 1),
			shakeStrength: loadout.pan.stats.shakeStrength * (panMultipliers?.shakeStrength ?? 1),
			shakeSpeed: loadout.pan.stats.shakeSpeed * (panMultipliers?.shakeSpeed ?? 1)
		});
		applyModifiers(bases, flats, boosts, multipliers, getPanStaticPassiveModifiers(loadout.pan.id));
	}
	if (loadout.shovel) {
		addStatMap(bases, loadout.shovel.stats);
		applyModifiers(bases, flats, boosts, multipliers, getShovelStaticPassiveModifiers(loadout.shovel.id));
	}

	if (loadout.panEnchant) {
		applyModifiers(bases, flats, boosts, multipliers, {
			base: loadout.panEnchant.modifiers.base,
			flats: loadout.panEnchant.modifiers.flats,
			boosts: loadout.panEnchant.modifiers.boosts
		});
	}
	applyModifiers(bases, flats, boosts, multipliers, loadout.shovelEnchant?.modifiers);
	applyModifiers(bases, flats, boosts, multipliers, loadout.necklace?.modifiers);
	applyModifiers(bases, flats, boosts, multipliers, loadout.charm?.modifiers);

	for (const ring of loadout.rings.slice(0, MAX_RING_SLOTS)) {
		applyModifiers(bases, flats, boosts, multipliers, ring?.modifiers);
	}

	let hasSummitSeeker = false;
	let hasBunny = false;
	let hasEqualizer = false;
	let hasPurityRune = false;

	for (const rune of loadout.runes) {
		if (rune.id === 'purity') {
			hasPurityRune = true;
		}
		if (rune.id === 'summit-seeker') {
			hasSummitSeeker = true;
		} else if (rune.id === 'bunny') {
			hasBunny = true;
		} else if (rune.id === 'equalizer') {
			hasEqualizer = true;
		} else if (rune.id === 'sunblessed') {
			if (!isNight) applyModifiers(bases, flats, boosts, multipliers, rune.modifiers);
		} else if (rune.id === 'abyssal') {
			if (isNight) boosts.luck += 0.2;
		} else {
			applyModifiers(bases, flats, boosts, multipliers, rune.modifiers);
		}
	}

	let hasLuckTotem = false;
	let hasStrengthTotem = false;
	let hasLuminantTotem = false;
	for (const source of loadout.extraSources) {
		if (source.id === 'totem-luck-totem') hasLuckTotem = true;
		else if (source.id === 'totem-strength-totem') hasStrengthTotem = true;
		else if (source.id === 'totem-luminant-totem') hasLuminantTotem = true;
		applyModifiers(bases, flats, boosts, multipliers, source.modifiers);
	}

	addStatMap(flats, loadout.extraFlats);
	addStatMap(boosts, loadout.extraBoosts);

	const dynToolBoosts = getDynamicToolPassiveBoosts(
		loadout.pan?.id ?? null,
		loadout.shovel?.id ?? null,
		isNight,
		hasLuckTotem,
		hasStrengthTotem,
		hasLuminantTotem
	);
	boosts.luck += dynToolBoosts.luck;
	boosts.capacity += dynToolBoosts.capacity;
	boosts.digSpeed += dynToolBoosts.digSpeed;
	boosts.shakeSpeed += dynToolBoosts.shakeSpeed;
	boosts.digStrength += dynToolBoosts.digStrength;
	boosts.shakeStrength += dynToolBoosts.shakeStrength;

	if (hasSummitSeeker) {
		const walkSpeedFinal =
			calculateFinalStat(bases.walkSpeed, flats.walkSpeed, boosts.walkSpeed) *
			multipliers.walkSpeed;
		const summitBonus = Math.max(0, walkSpeedFinal) * 0.05;
		boosts.digSpeed += summitBonus;
		boosts.shakeSpeed += summitBonus;
	}

	if (hasBunny) {
		const jumpPowerFinal =
			calculateFinalStat(bases.jumpPower, flats.jumpPower, boosts.jumpPower) *
			multipliers.jumpPower;
		const bunnyBonus = Math.max(0, jumpPowerFinal) * 0.05;
		boosts.modifierBoost += bunnyBonus;
	}

	const trinketId = loadout.pan ? (loadout.panTrinket?.id ?? null) : null;
	if (trinketId === 'nomads-compass') {
		// 6 charted deposits × +15% = ×1.9 multiplier on final Luck
		multipliers.luck *= 1.9;
		multipliers.nightLuck *= 1.9;
	} else if (trinketId === 'embalmers-salt') {
		const capacityFinal = Math.max(
			0,
			calculateFinalStat(bases.capacity, flats.capacity, boosts.capacity) * multipliers.capacity
		);
		if (capacityFinal > 0) {
			boosts.sellBoost += getEmbalmersSaltSellBoost(
				capacityFinal,
				options?.hasFullDigQuality ?? true,
				Boolean(options?.volcanicEruption)
			);
		}
	} else if (trinketId === 'senet-die') {
		// 6-sided die on final Luck: (0.5 + 0.75 + 1 + 1.25 + 1.5 + 3) / 6 = 4/3 expected multiplier
		multipliers.luck *= 4 / 3;
		multipliers.nightLuck *= 4 / 3;
	} else if (trinketId === 'mass-reactor' || (trinketId === 'beach-umbrella' && !hasPurityRune)) {
		const capacityFinal = Math.max(
			0,
			calculateFinalStat(bases.capacity, flats.capacity, boosts.capacity) * multipliers.capacity
		);
		if (capacityFinal > 0) {
			if (trinketId === 'mass-reactor') {
				bases.luck += 25 * Math.max(0, Math.sqrt(capacityFinal) - 20);
			} else {
				const rawModBoost =
					(boosts.modifierBoost + bases.modifierBoost + flats.modifierBoost) *
					multipliers.modifierBoost;
				const modifierBoostPct = Math.max(0, Math.round(rawModBoost * 100));
				const effMB1 =
					(100 + modifierBoostPct) *
					(options?.solarMagnifier ? 2 : 1) *
					(options?.modifierSurge ? 2 : 1);
				const anyModChance = Math.min(0.994, (effMB1 / 1680) * 0.994);
				bases.luck += 25 * Math.sqrt(capacityFinal) * anyModChance;
			}
		}
	}

	const result = {} as CalculatedStats;
	for (const key of ALL_STAT_KEYS) {
		const rawFinal = isBoostOnlyStat(key)
			? boosts[key] + bases[key] + flats[key]
			: calculateFinalStat(bases[key], flats[key], boosts[key]);
		const breakdown: StatBreakdown = {
			base: bases[key],
			flats: flats[key],
			boosts: boosts[key],
			multiplier: multipliers[key],
			final: rawFinal * multipliers[key]
		};
		result[key] = breakdown;
	}

	if (hasEqualizer) {
		const avgSpeed = (result.digSpeed.final + result.shakeSpeed.final) / 2;
		result.digSpeed = { ...result.digSpeed, final: avgSpeed };
		result.shakeSpeed = { ...result.shakeSpeed, final: avgSpeed };
	}

	return result;
}
