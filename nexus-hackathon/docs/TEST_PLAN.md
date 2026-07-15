# Test plan

Run `pnpm test` for matching and mission state-machine tests. Manually: open two browser profiles on the LAN address, create a critical medical need as one profile, accept as the other, start/resolve it, exchange chat, and confirm both windows update. Restart server and verify the SQLite data remains. Disable public internet (while retaining local Wi-Fi) and repeat. Test the accept race with two windows.
