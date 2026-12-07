<script lang="ts">
	import { t } from '$lib/i18n/translation';
	import { ArrowUpDown, Clock, LocateFixed } from '@lucide/svelte';
	import type * as maplibregl from 'maplibre-gl';
	import * as RadioGroup from '$lib/components/ui/radio-group';
	import Button from '$lib/components/ui/button/button.svelte';
	import { Label } from '$lib/components/ui/label';
	import {
		type CyclingSpeed,
		type PedestrianSpeed,
		type ElevationCosts,
		type Mode,
		type PedestrianProfile,
		type ServerConfig
	} from '@motis-project/motis-client';
	import AddressTypeahead from '$lib/AddressTypeahead.svelte';
	import AdvancedOptions from '$lib/AdvancedOptions.svelte';
	import DateInput from '$lib/DateInput.svelte';
	import { posToLocation, type Location } from '$lib/Location';
	import type { PrePostDirectMode } from '$lib/Modes';
    import { page } from '$app/state';
    import { forgetPosition, rememberPosition } from '$lib/lastPosition';

	let {
		geocodingBiasPlace,
		serverConfig,
		advancedOptionsOpen = $bindable(),
		from = $bindable(),
		to = $bindable(),
		time = $bindable(),
		arriveBy = $bindable(),
		pedestrianProfile = $bindable(),
		useRoutedTransfers = $bindable(),
		maxTransfers = $bindable(),
		requireCarTransport = $bindable(),
		requireBikeTransport = $bindable(),
		noCompulsoryReservation = $bindable(),
		transitModes = $bindable(),
		preTransitModes = $bindable(),
		postTransitModes = $bindable(),
		directModes = $bindable(),
		elevationCosts = $bindable(),
		transferTimeFactor = $bindable(),
		maxPreTransitTime = $bindable(),
		maxPostTransitTime = $bindable(),
		maxDirectTime = $bindable(),
		ignorePreTransitRentalReturnConstraints = $bindable(),
		ignorePostTransitRentalReturnConstraints = $bindable(),
		ignoreDirectRentalReturnConstraints = $bindable(),
		preTransitProviderGroups = $bindable(),
		postTransitProviderGroups = $bindable(),
		directProviderGroups = $bindable(),
		vehicleHeight = $bindable(),
		vehicleWidth = $bindable(),
		vehicleLength = $bindable(),
		vehicleWeight = $bindable(),
		vehicleHazmat = $bindable(),
		vehicleHazmatWater = $bindable(),
		vehicleAxleCount = $bindable(),
		vehicleAxleLoad = $bindable(),
		vehicleTrailer = $bindable(),
		vehicleTopSpeed = $bindable(),
		vehicleLezAccess = $bindable(),
		via = $bindable(),
		viaMinimumStay = $bindable(),
		viaLabels = $bindable(),
		pedestrianSpeed = $bindable(),
		cyclingSpeed = $bindable(),
		additionalTransferTime = $bindable(),
        following = $bindable(false),
		hasDebug = false
	}: {
		geocodingBiasPlace?: maplibregl.LngLatLike;
		serverConfig: ServerConfig | undefined;
		advancedOptionsOpen: boolean;
		from: Location;
		to: Location;
		time: Date;
		arriveBy: boolean;
		pedestrianProfile: PedestrianProfile;
		useRoutedTransfers: boolean;
		maxTransfers: number;
		requireCarTransport: boolean;
		requireBikeTransport: boolean;
		noCompulsoryReservation: boolean;
		transitModes: Mode[];
		preTransitModes: PrePostDirectMode[];
		postTransitModes: PrePostDirectMode[];
		directModes: PrePostDirectMode[];
		elevationCosts: ElevationCosts;
		transferTimeFactor: number;
		maxPreTransitTime: number;
		maxPostTransitTime: number;
		maxDirectTime: number;
		ignorePreTransitRentalReturnConstraints: boolean;
		ignorePostTransitRentalReturnConstraints: boolean;
		ignoreDirectRentalReturnConstraints: boolean;
		preTransitProviderGroups: string[];
		postTransitProviderGroups: string[];
		directProviderGroups: string[];
		vehicleHeight: number;
		vehicleWidth: number;
		vehicleLength: number;
		vehicleWeight: number;
		vehicleHazmat: boolean;
		vehicleHazmatWater: boolean;
		vehicleAxleCount: number;
		vehicleAxleLoad: number;
		vehicleTrailer: boolean;
		vehicleTopSpeed: number;
		vehicleLezAccess: boolean;
		via: undefined | Location[];
		viaMinimumStay: undefined | number[];
		viaLabels: Record<string, string>;
		pedestrianSpeed: PedestrianSpeed;
		cyclingSpeed: CyclingSpeed;
		additionalTransferTime: number | undefined;
        following: boolean;
		hasDebug: boolean;
	} = $props();

	let fromItems = $state<Array<Location>>([]);
	let toItems = $state<Array<Location>>([]);
    // "My location" starts following: From is kept at the user's position while moving
    const FOLLOW_MIN_DISTANCE_M = 50;
    const FOLLOW_MIN_INTERVAL_MS = 15000;
    let watchId: number | undefined;
    let lastApplied: { lat: number; lon: number; at: number } | undefined;

    const distanceM = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
        const rad = Math.PI / 180;
        const dLat = (b.lat - a.lat) * rad;
        const dLon = (b.lon - a.lon) * rad;
        const h =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
        return 2 * 6371000 * Math.asin(Math.sqrt(h));
    };

    const stopFollowing = () => {
        forgetPosition('search');
        if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
        watchId = undefined;
        lastApplied = undefined;
        following = false;
    };

    const applyPosition = (position: GeolocationPosition) => {
        const { latitude: lat, longitude: lon, accuracy } = position.coords;
        rememberPosition('search', lat, lon);
        const now = Date.now();
        if (lastApplied) {
            if (page.state.selectedItinerary) return; // keep an open journey on screen
            if (now - lastApplied.at < FOLLOW_MIN_INTERVAL_MS) return;
            if (distanceM(lastApplied, { lat, lon }) < Math.max(FOLLOW_MIN_DISTANCE_M, accuracy)) return;
        }
        lastApplied = { lat, lon, at: now };
        from = posToLocation({ lat, lon }, 0);
        if (time.getTime() < now) time = new Date(now);
    };

    const getLocation = () => {
        if (following) {
            stopFollowing();
            return;
        }
        if (!navigator?.geolocation) return;
        following = true;
        watchId = navigator.geolocation.watchPosition(
            applyPosition,
            (e) => {
                console.log(e);
                if (e.code === e.PERMISSION_DENIED) stopFollowing();
            },
            { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
        );
    };

    // Stop following when From is changed by anything other than this feature
    $effect(() => {
        const m = from?.match;
        if (following && lastApplied) {
            if (!m || distanceM(lastApplied, { lat: m.lat, lon: m.lon }) > 5) stopFollowing();
        }
    });

    // Stop watching when the search mask goes away (e.g. tab switch)
    $effect(() => () => stopFollowing());

    // Stop the position watch when following is turned off from outside (e.g. the reset)
    $effect(() => {
        if (!following && watchId !== undefined) stopFollowing();
    });
</script>

<div
	id="searchmask-container"
	class="flex max-h-full min-h-0 flex-col space-y-4 overflow-hidden p-4 relative"
>
	<AddressTypeahead
		place={geocodingBiasPlace}
		name="from"
		placeholder={t.from}
		bind:selected={from}
		bind:items={fromItems}
        endInset={30}
        reserve={100}
        onClear={stopFollowing}
    />
	<AddressTypeahead
		place={geocodingBiasPlace}
		name="to"
		placeholder={t.to}
		bind:selected={to}
		bind:items={toItems}
	/>
    <Button
            variant="ghost"
            title={following ? 'Stop following my location' : t.myLocation}
            class="absolute z-10 right-4 top-0 {following ? 'text-blue-600' : ''}"
            size="icon"
            onclick={() => getLocation()}
    >
        <LocateFixed class="w-5 h-5" />
    </Button>

	<Button
		class="absolute z-10 right-20 top-6"
		variant="outline"
		title={t.reverseDirections}
		size="icon"
		onclick={() => {
			const tmp = to;
			to = from;
			from = tmp;

			const tmpItems = toItems;
			toItems = fromItems;
			fromItems = tmpItems;
		}}
	>
		<ArrowUpDown class="w-5 h-5" />
	</Button>
	<div class="flex min-h-0 flex-row gap-1.5 md:gap-2 flex-wrap">
        <DateInput bind:value={time} class="px-1.5 md:px-3" />
        <Button
                variant="ghost"
                size="icon"
                class="w-7 px-0 md:w-9 -mx-[3px] md:mx-0"
                title="t.resetTimeToNow"
                aria-label="t.resetTimeToNow"
                onclick={() => (time = new Date())}
        >
            <Clock class="h-4 w-4 md:h-5 md:w-5" />
        </Button>
		<RadioGroup.Root
			class="flex"
			bind:value={() => (arriveBy ? 'arrival' : 'departure'), (v) => (arriveBy = v === 'arrival')}
		>
			<Label
				for="departure"
				class="flex items-center rounded-md border-2 border-muted bg-popover p-1 px-2 hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-blue-600 hover:cursor-pointer"
			>
				<RadioGroup.Item
					value="departure"
					id="departure"
					class="sr-only"
					aria-label={t.departure}
				/>
				<span>{t.departure}</span>
			</Label>
			<Label
				for="arrival"
				class="flex items-center rounded-md border-2 border-muted bg-popover p-1 px-2 hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-blue-600 hover:cursor-pointer"
			>
				<RadioGroup.Item value="arrival" id="arrival" class="sr-only" aria-label={t.arrival} />
				<span>{t.arrival}</span>
			</Label>
		</RadioGroup.Root>
		<AdvancedOptions
			{serverConfig}
			bind:advancedOptionsOpen
			bind:useRoutedTransfers
			bind:wheelchair={
				() => pedestrianProfile === 'WHEELCHAIR',
				(v) => (pedestrianProfile = v ? 'WHEELCHAIR' : 'FOOT')
			}
			bind:maxTransfers
			maxTravelTime={undefined}
			bind:requireBikeTransport
			bind:requireCarTransport
			bind:noCompulsoryReservation
			bind:transitModes
			bind:preTransitModes
			bind:postTransitModes
			bind:directModes
			bind:transferTimeFactor
			bind:maxPreTransitTime
			bind:maxPostTransitTime
			bind:maxDirectTime
			bind:elevationCosts
			bind:ignorePreTransitRentalReturnConstraints
			bind:ignorePostTransitRentalReturnConstraints
			bind:ignoreDirectRentalReturnConstraints
			bind:preTransitProviderGroups
			bind:postTransitProviderGroups
			bind:directProviderGroups
			bind:vehicleHeight
			bind:vehicleWidth
			bind:vehicleLength
			bind:vehicleWeight
			bind:vehicleHazmat
			bind:vehicleHazmatWater
			bind:vehicleAxleCount
			bind:vehicleAxleLoad
			bind:vehicleTrailer
			bind:vehicleTopSpeed
			bind:vehicleLezAccess
			bind:via
			bind:viaMinimumStay
			bind:viaLabels
			bind:pedestrianSpeed
			bind:cyclingSpeed
			bind:additionalTransferTime
			bind:pedestrianProfile
			{hasDebug}
		/>
	</div>
</div>
