<script lang="ts">
    import AddressTypeahead from '$lib/AddressTypeahead.svelte';
    import { type Location } from '$lib/Location';
    import { t } from '$lib/i18n/translation';
    import { onClickStop } from '$lib/utils';
    import { reverseGeocode } from '@motis-project/motis-client';

    let {
        time = $bindable(),
        resetKey = 0
    }: {
        time: Date;
        resetKey?: number;
    } = $props();

    let from = $state<Location>() as Location;
    let fromItems = $state<Array<Location>>([]);

    // Clears the box when the page's search reset is pressed
    let lastResetKey = resetKey;
    $effect(() => {
        if (resetKey !== lastResetKey) {
            lastResetKey = resetKey;
            from = undefined as unknown as Location;
            fromItems = [];
        }
    });

    // Look up the stop closest to the user's current position and open its
    // departures card, exactly as if the stop had been clicked on the map.
    let findingNearest = $state(false);

    const showNearestStopDepartures = () => {
        if (findingNearest || !navigator.geolocation) return;
        findingNearest = true;
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                try {
                    const { data, error } = await reverseGeocode({
                        query: {
                            place: `${pos.coords.latitude},${pos.coords.longitude}`,
                            type: ['STOP'],
                            numResults: 1
                        }
                    });
                    const nearest = data?.[0];
                    if (error || !nearest) {
                        return;
                    }
                    onClickStop(nearest.name, nearest.id, new Date(), false, false, false);
                } catch (e) {
                    console.log(e);
                } finally {
                    findingNearest = false;
                }
            },
            (err) => {
                console.log(err);
                findingNearest = false;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
        );
    };
</script>

<div id="searchmask-container" class="flex flex-col space-y-4 p-4 relative">
    <AddressTypeahead
            name="from"
            placeholder={t.from}
            bind:selected={from}
            bind:items={fromItems}
            type="STOP"
            onChange={(location) => {
          if (location.match) {
             onClickStop(location.label, location.match.id, time);
          }
       }}
            onNearest={showNearestStopDepartures}
            nearestBusy={findingNearest}
    />
</div>