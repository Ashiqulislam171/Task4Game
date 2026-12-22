
let moves = ["Rock", "Paper", "Scissors"];
let currentRound = null;
let roundLoading = false;
let draggedIndex = null;

const emojis = {
    Rock: "✊",
    Paper: "✋",
    Scissors: "✌️",
    Fire: "🔥",
    Water: "💧",
    Earth: "🌍",
    Osiris: "☀️",
    Borg: "🤖",
    Thunder: "⚡",
    Shadow: "🌑",
    Ice: "❄️",
    Wind: "🌪️",
    Phoenix: "🔥",
    Storm: "⛈️",
    Dragon: "🐉"
};

const randomNames = [
    "Osiris", "Fire", "Borg", "Thunder",
    "Shadow", "Ice", "Wind", "Water",
    "Earth", "Phoenix", "Storm", "Dragon"
];

function getEmoji(name) {
    return emojis[name] || "⚔️";
}

// =====================================
// DISPLAY MOVE BUTTONS
// =====================================

function renderMoves() {
    const container = document.getElementById("moveButtons");
    container.innerHTML = "";

    moves.forEach((move, index) => {
        const button = document.createElement("button");

        button.className = "move-btn";
        button.disabled = roundLoading || !currentRound;

        button.innerHTML = `
            ${getEmoji(move)}
            <span>${move}</span>
        `;

        button.addEventListener("click", () => playGame(index));

        container.appendChild(button);
    });
}

// =====================================
// START A NEW ROUND
// =====================================

async function startNewRound() {
    if (roundLoading) return;

    roundLoading = true;
    currentRound = null;
    renderMoves();

    document.getElementById("resultText").textContent =
        "Preparing Battle...";

    document.getElementById("resultDescription").textContent =
        "Computer is committing to its move.";

    document.getElementById("playerMove").textContent = "❔";
    document.getElementById("computerMove").textContent = "❔";

    document.getElementById("playerMoveName").textContent = "Your Move";
    document.getElementById("computerMoveName").textContent = "Computer Move";

    try {
        const response = await fetch("/api/game/new-round", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ moves: moves })
        });

        if (!response.ok) {
            throw new Error(await response.text());
        }

        currentRound = await response.json();

        // Keep the exact move order used for this round
        currentRound.moves = [...moves];

        document.getElementById("resultText").textContent =
            "Ready to Battle?";

        document.getElementById("resultDescription").textContent =
            "Computer has committed. Now choose your move!";

    } catch (error) {
        document.getElementById("resultText").textContent =
            "Server Connection Error";

        document.getElementById("resultDescription").textContent =
            error.message;

        console.error(error);

    } finally {
        roundLoading = false;
        renderMoves();
    }
}

// =====================================
// VERIFY HMAC COMMITMENT
// =====================================

async function verifyCommitment(
    roundId,
    moveIndex,
    moveName,
    secret,
    commitment
) {
    try {
        const encoder = new TextEncoder();

        const keyBytes = Uint8Array.from(
            secret.match(/.{1,2}/g),
            byte => parseInt(byte, 16)
        );

        const key = await crypto.subtle.importKey(
            "raw",
            keyBytes,
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"]
        );

        const message = `${roundId}:${moveIndex}:${moveName}`;

        const signature = await crypto.subtle.sign(
            "HMAC",
            key,
            encoder.encode(message)
        );

        const calculatedHash = Array.from(
            new Uint8Array(signature)
        )
            .map(byte => byte.toString(16).padStart(2, "0"))
            .join("");

        return calculatedHash === commitment.toLowerCase();

    } catch (error) {
        console.error("HMAC verification failed:", error);
        return false;
    }
}

// =====================================
// PLAY GAME
// =====================================

async function playGame(playerIndex) {
    if (!currentRound || roundLoading) return;

    roundLoading = true;
    renderMoves();

    const selectedRound = currentRound;
    const roundMoves = selectedRound.moves;

    currentRound = null;

    document.getElementById("resultText").textContent =
        "Calculating Result...";

    try {
        const response = await fetch("/api/game/play", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                roundId: selectedRound.roundId,
                playerMoveIndex: playerIndex
            })
        });

        if (!response.ok) {
            throw new Error(await response.text());
        }

        const result = await response.json();

        const computerIndex = result.computerMoveIndex;

        const playerMove = roundMoves[playerIndex];
        const computerMove = roundMoves[computerIndex];

        const verified = await verifyCommitment(
            selectedRound.roundId,
            computerIndex,
            computerMove,
            result.secret,
            selectedRound.commitment
        );

        document.getElementById("playerMove").textContent =
            getEmoji(playerMove);

        document.getElementById("computerMove").textContent =
            getEmoji(computerMove);

        document.getElementById("playerMoveName").textContent =
            playerMove;

        document.getElementById("computerMoveName").textContent =
            computerMove;

        if (!verified) {
            document.getElementById("resultText").textContent =
                "Verification Failed!";

            document.getElementById("resultDescription").textContent =
                "Computer move could not be verified.";

            return;
        }

        if (playerIndex === computerIndex) {
            document.getElementById("resultText").textContent = "DRAW!";

            document.getElementById("resultDescription").textContent =
                "Both players selected " + playerMove + ".";

        } else {
            const half = (roundMoves.length - 1) / 2;
            let playerWins = false;

            for (let i = 1; i <= half; i++) {
                const beatenIndex =
                    (playerIndex - i + roundMoves.length) % roundMoves.length;

                if (beatenIndex === computerIndex) {
                    playerWins = true;
                    break;
                }
            }

            if (playerWins) {
                document.getElementById("resultText").textContent =
                    "YOU WIN! 🎉";

                document.getElementById("resultDescription").textContent =
                    playerMove + " beats " + computerMove + ".";

            } else {
                document.getElementById("resultText").textContent =
                    "YOU LOSE!";

                document.getElementById("resultDescription").textContent =
                    computerMove + " beats " + playerMove + ".";
            }
        }

        document.getElementById("resultDescription").textContent +=
            " HMAC verification successful ✓";

    } catch (error) {
        document.getElementById("resultText").textContent =
            "Something went wrong!";

        document.getElementById("resultDescription").textContent =
            error.message;

        console.error(error);

    } finally {
        roundLoading = false;
        renderMoves();
    }
}

// =====================================
// RESET GAME
// =====================================

function resetGame() {
    startNewRound();
}

// =====================================
// SETTINGS
// =====================================

function openSettings() {
    renderSettings();
    document.getElementById("settingsModal").style.display = "flex";
}

function closeSettings() {
    document.getElementById("settingsModal").style.display = "none";
}

// =====================================
// RENDER SETTINGS WITH DRAG AND DROP
// =====================================

function renderSettings() {
    const container = document.getElementById("settingsMoves");
    container.innerHTML = "";

    moves.forEach((move, index) => {
        const row = document.createElement("div");

        row.style.display = "flex";
        row.style.gap = "8px";
        row.style.marginBottom = "10px";
        row.style.alignItems = "center";
        row.style.padding = "8px";
        row.style.borderRadius = "8px";
        row.style.border = "1px solid #555";
        row.style.background = "#252535";

        // Drag handle
        const handle = document.createElement("span");
        handle.textContent = "☰";
        handle.className = "drag-handle";
        handle.draggable = true;
        handle.title = "Drag to reorder";
        handle.style.cursor = "grab";
        handle.style.fontSize = "22px";
        handle.style.padding = "5px";

        // Move name input
        const input = document.createElement("input");
        input.type = "text";
        input.value = move;
        input.className = "form-control";
        input.maxLength = 25;

        input.addEventListener("input", () => {
            moves[index] = input.value;
        });

        // Move up button
        const up = document.createElement("button");
        up.textContent = "↑";
        up.className = "btn btn-secondary";

        up.addEventListener("click", () => {
            if (index > 0) {
                [moves[index - 1], moves[index]] =
                    [moves[index], moves[index - 1]];

                renderSettings();
            }
        });

        // Move down button
        const down = document.createElement("button");
        down.textContent = "↓";
        down.className = "btn btn-secondary";

        down.addEventListener("click", () => {
            if (index < moves.length - 1) {
                [moves[index + 1], moves[index]] =
                    [moves[index], moves[index + 1]];

                renderSettings();
            }
        });

        // Start dragging
        handle.addEventListener("dragstart", (event) => {
            draggedIndex = index;

            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));

            row.style.opacity = "0.4";
        });

        // Allow dropping
        row.addEventListener("dragover", (event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            row.style.border = "2px dashed #00d4ff";
        });

        row.addEventListener("dragleave", () => {
            row.style.border = "1px solid #555";
        });

        // Drop move into new position
        row.addEventListener("drop", (event) => {
            event.preventDefault();

            const fromIndex = draggedIndex;
            const toIndex = index;

            if (
                fromIndex !== null &&
                fromIndex !== toIndex &&
                fromIndex >= 0 &&
                fromIndex < moves.length
            ) {
                const movedItem = moves.splice(fromIndex, 1)[0];
                moves.splice(toIndex, 0, movedItem);
            }

            draggedIndex = null;
            renderSettings();
        });

        handle.addEventListener("dragend", () => {
            draggedIndex = null;
            renderSettings();
        });

        row.appendChild(handle);
        row.appendChild(input);
        row.appendChild(up);
        row.appendChild(down);

        container.appendChild(row);
    });
}

// =====================================
// ADD NEW MOVE
// =====================================

function addMove() {
    if (moves.length >= 25) {
        alert("Maximum 25 moves allowed.");
        return;
    }

    const availableNames = randomNames.filter(
        name => !moves.includes(name)
    );

    let newName;

    if (availableNames.length > 0) {
        newName = availableNames[
            Math.floor(Math.random() * availableNames.length)
        ];
    } else {
        newName = "Move" + (moves.length + 1);
    }

    moves.push(newName);
    renderSettings();
}

// =====================================
// SAVE SETTINGS
// =====================================

function saveSettings() {
    moves = moves.map(move => move.trim());

    if (moves.some(move => !move)) {
        alert("Move names cannot be empty.");
        return;
    }

    if (moves.length < 3 || moves.length % 2 === 0) {
        alert("The number of moves must be odd and at least 3.");
        return;
    }

    if (
        new Set(moves.map(move => move.toLowerCase())).size !== moves.length
    ) {
        alert("Move names must be unique.");
        return;
    }

    closeSettings();
    startNewRound();
}

// =====================================
// INITIALIZE GAME
// =====================================

document.addEventListener("DOMContentLoaded", () => {
    renderMoves();
    startNewRound();
});

// Make functions available to HTML
window.openSettings = openSettings;
window.closeSettings = closeSettings;
window.addMove = addMove;
window.saveSettings = saveSettings;
window.resetGame = resetGame;
window.playGame = playGame;
