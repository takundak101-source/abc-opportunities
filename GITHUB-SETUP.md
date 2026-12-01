# ABC Opportunities – GitHub Actions Auto-Sync Setup

## How it works

Every 30 minutes, GitHub's cloud servers automatically:
1. Check applynow.co.zw for new posts
2. Add any new posts to your site
3. Rebuild the site
4. Deploy live to Firebase Hosting

**You post once on applynow.co.zw → it appears on abcopportunities.com automatically.**
Your PC does not need to be on.

---

## One-time Setup (do this once)

### Step 1 – Create a GitHub repository

1. Go to [github.com](https://github.com) and sign in (or create a free account)
2. Click **New repository**
3. Name it `abc-opportunities`
4. Set it to **Private**
5. Click **Create repository**

### Step 2 – Push your code to GitHub

Open PowerShell in the `website` folder and run:

```powershell
cd "c:\Users\takunda\Documents\abc opportunities\abc opportunities\website"
git init
git add .
git commit -m "initial commit"
git branch -M main
git remote add origin https://github.com/takundak101-source/abc-opportunities.git
git push -u origin main
```

### Step 3 – Get your Firebase Service Account key

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select project **abcopportunities-3751a**
3. Click the ⚙️ gear → **Project Settings** → **Service accounts** tab
4. Click **Generate new private key** → Download the JSON file
5. Open the JSON file in Notepad and **copy all the contents**

### Step 4 – Add secrets to GitHub

1. On GitHub, go to your repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret** and add these two:

| Secret Name | Value |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Paste the entire contents of the JSON file you downloaded |
| `FIREBASE_API_KEY` | Your Firebase Web API Key (Project Settings → General → Web API Key) |
| `ADSENSE_CLIENT` | `ca-pub-1723560365315815` |
| `ADMIN_EMAIL` | *(Optional)* Your Firebase Auth admin email (e.g. `takundakondongwe@gmail.com`) to restrict `/admin` access to only that email |

### Step 5 – Enable GitHub Actions

1. In your GitHub repo, click the **Actions** tab
2. If prompted, click **Enable Actions**
3. Click on **Sync ApplyNow Posts & Deploy**
4. Click **Run workflow** → **Run workflow** to test it manually

---

## After setup — it's fully automatic

- Every 30 minutes GitHub checks for new posts
- If new posts are found → site rebuilds and deploys (~3 minutes)
- You can also trigger it instantly: GitHub → Actions → **Run workflow**

## Check if it's working

Go to your GitHub repo → **Actions** tab → you'll see each run with a green ✅ or red ❌

## Logs

Each run shows exactly which new posts were found and deployed.
