/** Zo maak je een Garmin-sleutel; gebruikt bij Instellingen en op /welkom. */
export function GarminSteps() {
  return (
    <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-zinc-700">
      <li>
        Open{" "}
        <a
          className="font-medium text-brand-700 underline"
          href="https://connect.garmin.com/app/settings/personalApiToken"
          target="_blank"
          rel="noreferrer"
        >
          Garmin Connect → Instellingen → Personal API
        </a>
        .
      </li>
      <li>Klik op Create, kies als geldigheid 1 jaar en kopieer de sleutel (je ziet hem maar één keer).</li>
      <li>Plak hem hieronder. Hij wordt versleuteld opgeslagen en is daarna niet meer zichtbaar.</li>
    </ol>
  );
}
