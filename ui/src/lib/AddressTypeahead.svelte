<script lang="ts">
	import { Combobox } from 'bits-ui';
	import { geocode, type LocationType, type Match, type Mode } from '@motis-project/motis-client';
	import { MapPinHouse as House, MapPin as Place, X } from '@lucide/svelte';
	import { parseCoordinatesToLocation, type Location } from './Location';
	import { language } from './i18n/translation';
	import * as maplibregl from 'maplibre-gl';
	import { getModeStyle, type LegLike } from './modeStyle';
    import { untrack } from 'svelte';
	let {
		items = $bindable([]),
		selected = $bindable(),
		placeholder,
		name,
		place,
		type,
		transitModes,
		onChange = () => {},
        onNearest,
        nearestBusy = false,
        endInset = 0,
        reserve = 0,
        onClear = () => {},
    }: {
		items?: Array<Location>;
		selected: Location;
		placeholder?: string;
		name?: string;
		place?: maplibregl.LngLatLike;
		type?: undefined | LocationType;
		transitModes?: Mode[];
		onChange?: (location: Location) => void;
        onNearest?: () => void;
        nearestBusy?: boolean;
        endInset?: number;
        reserve?: number;
        onClear?: () => void;
    } = $props();

	let inputValue = $state('');
	let match = $state('');

    // Space needed on the right (px): the buttons drawn inside the box, or `reserve`
    // if other buttons overlay the box and typed text must stay clear of them
    const padRight = $derived(
        Math.max(reserve, endInset + (inputValue ? 28 : 0) + (onNearest ? 28 : 0))
    );

    // Empties the text box only. `selected` is left untouched, so an existing
    // search or departures card stays until a new entry is chosen.
    const clearInput = () => {
        clearTimeout(timer);
        inputValue = '';
        match = ''; // lets the same entry be picked again afterwards
        items = [];
        if (ref) {
            (ref as HTMLInputElement).value = '';
            ref.focus();
        }
        onClear();
    };

	const getDisplayArea = (match: Match | undefined) => {
		if (match) {
			const matchedArea = match.areas.find((a) => a.matched);
			const defaultArea = match.areas.find((a) => a.default);
			if (matchedArea?.name.match(/^[0-9]*$/)) {
				matchedArea.name += ' ' + defaultArea?.name;
			}

			/* eslint-disable-next-line svelte/prefer-svelte-reactivity */
			const areas = new Set<number>();

			match.areas.forEach((a, i) => {
				if (a.matched || a.unique || a.default || a.adminLevel == 2 || a.adminLevel == 4) {
					if (a.name != match.name) {
						areas.add(i);
					}
				}
			});

			const sorted = Array.from(areas);
			sorted.sort((a, b) => b - a);

			return sorted.map((a) => match.areas[a].name).join(', ');
		}
		return '';
	};

    const getLabel = (match: Match) => match.name;

	const updateGuesses = async () => {
		const coord = parseCoordinatesToLocation(inputValue);
		if (coord) {
			selected = coord;
			items = [];
			onChange(selected);
			return;
		}

		const pos = place ? maplibregl.LngLat.convert(place) : undefined;
		const biasPlace = pos ? { place: `${pos.lat},${pos.lng}` } : {};
		const { data: matches, error } = await geocode({
			query: {
				...biasPlace,
				text: inputValue,
				language: [language],
				mode: transitModes,
				type: type ? [type] : undefined
			}
		});
		if (error) {
			console.error('TYPEAHEAD ERROR: ', error);
			return;
		}
        if (!inputValue) return;   // input was cleared while the request was running

		items = matches!.map((match: Match): Location => {
			return {
				label: getLabel(match),
				match
			};
		});
	};

	const deserialize = (s: string): Location => {
		const x = JSON.parse(s);
		return {
			match: x,
			label: getLabel(x)
		};
	};

    $effect(() => {
        if (selected?.match) {
            match = JSON.stringify(selected.match);
            inputValue = selected.label!;
        } else if (untrack(() => match)) {
            // selection was reset from outside
            clearTimeout(timer);
            match = '';
            inputValue = '';
            items = [];
            if (ref) (ref as HTMLInputElement).value = '';
        }
    });

	let ref = $state<HTMLElement | null>(null);
	$effect(() => {
		if (ref && inputValue) {
			(ref as HTMLInputElement).value = inputValue;
		}
	});

	let timer: ReturnType<typeof setTimeout>;
	$effect(() => {
		if (inputValue) {
			clearTimeout(timer);
			timer = setTimeout(() => {
				updateGuesses();
			}, 150);
		}
	});
</script>

{#snippet modeCircle(mode: Mode)}
	{@const modeIcon = getModeStyle({ mode } as LegLike)[0]}
	{@const modeColor = getModeStyle({ mode } as LegLike)[1]}
	<div
		style="background-color: {modeColor}; fill: white;"
		class="rounded-full flex items-center justify-center p-1"
	>
		<svg class="relative size-4 rounded-full">
			<use xlink:href={`#${modeIcon}`}></use>
		</svg>
	</div>
{/snippet}

<Combobox.Root
	type="single"
	allowDeselect={false}
	value={match}
	onValueChange={(e: string) => {
		if (e) {
			selected = deserialize(e);
			inputValue = selected.label!;
			onChange(selected);
		}
	}}
>
    <div class="relative w-full">
        <Combobox.Input
                {placeholder}
                {name}
                bind:ref
                class="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base md:text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                style={padRight ? `padding-right: ${padRight + 8}px` : undefined}
                autocomplete="off"
                oninput={(e: Event) => (inputValue = (e.currentTarget as HTMLInputElement).value)}
                aria-label={placeholder}
                data-combobox-input={inputValue}
        />
        <div class="absolute inset-y-0 flex items-center" style="right: {endInset + 4}px">
            {#if inputValue}
                <button
                        type="button"
                        class="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                        title="Clear"
                        aria-label="Clear"
                        onclick={clearInput}
                >
                    <X class="size-4" />
                </button>
            {/if}
            {#if onNearest}
                <button
                        type="button"
                        class="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                        title="My closest stop"
                        aria-label="My closest stop"
                        disabled={nearestBusy}
                        onclick={onNearest}
                >
                    <Place class="size-4 {nearestBusy ? 'animate-pulse' : ''}" />
                </button>
            {/if}
        </div>
    </div>
	{#if items.length !== 0}
		<Combobox.Portal>
			<Combobox.Content
				align="start"
				class="absolute top-2 w-[var(--bits-combobox-anchor-width)] z-50 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md outline-none"
			>
				{#each items as item (item.match)}
					<Combobox.Item
						class="flex w-full cursor-default select-none rounded-sm py-4 pl-4 pr-2 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50"
						value={JSON.stringify(item.match)}
						label={item.label}
					>
						<div class="flex items-center grow">
							<div class="size-6">
								{#if item.match?.type == 'STOP'}
									{@render modeCircle(item.match.modes?.length ? item.match.modes![0] : 'BUS')}
								{:else if item.match?.type == 'ADDRESS'}
									<House class="size-5" />
								{:else if item.match?.type == 'PLACE'}
									{#if !item.match?.category || item.match?.category == 'none'}
										<Place class="size-5" />
									{:else}
										<img
											src={`icons/categories/${item.match?.category}.svg`}
											alt={item.match?.category}
											class="size-5"
										/>
									{/if}
								{/if}
							</div>
							<div class="flex flex-col ml-4">
								<span class="font-semibold text-nowrap text-ellipsis overflow-hidden">
									{item.match?.name}
								</span>
								<span class="text-muted-foreground text-nowrap text-ellipsis overflow-hidden">
									{getDisplayArea(item.match)}
								</span>
							</div>
						</div>
						{#if item.match?.type == 'STOP'}
							<div class="mt-1 ml-4 flex flex-row gap-1.5 items-center">
								{#each item.match.modes! as mode, i (i)}
									{@render modeCircle(mode)}
								{/each}
							</div>
						{/if}
					</Combobox.Item>
				{/each}
			</Combobox.Content>
		</Combobox.Portal>
	{/if}
</Combobox.Root>
