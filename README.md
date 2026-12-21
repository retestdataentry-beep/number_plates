# Number Plates Manager

Standalone Next.js dashboard (no login required) for tracking test-ride number plates in Google Sheets.

## Google Sheet Setup

1. Create a new Google Sheet named **Number Plates** at [sheets.google.com](https://sheets.google.com).
2. Click **Share** and add the service account email as **Editor**:
   `sheet-writer@royal-enfield-data-app.iam.gserviceaccount.com`
3. Copy the Spreadsheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
4. Create `.env.local` (copy from `.env.example`) and set:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `GOOGLE_PRIVATE_KEY`
   - `NUMBER_PLATES_SHEET_ID`

The app automatically creates the `Plates` master tab, the `Lists` dropdown tab, and a separate subsheet tab for each number plate you add.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3001`.
