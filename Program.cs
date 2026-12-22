
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

// Enable HTML, CSS and JavaScript files
app.UseDefaultFiles();
app.UseStaticFiles();

// Store active game rounds temporarily
var rounds = new ConcurrentDictionary<string, GameRound>();

// =====================================
// CREATE A NEW ROUND
// =====================================

app.MapPost("/api/game/new-round", (JsonElement request) =>
{
    if (!request.TryGetProperty("moves", out var movesElement) ||
        movesElement.ValueKind != JsonValueKind.Array)
    {
        return Results.BadRequest("Invalid moves.");
    }

    var moves = movesElement
        .EnumerateArray()
        .Select(x => x.GetString()?.Trim() ?? "")
        .ToArray();

    if (moves.Length < 3 || moves.Length % 2 == 0)
    {
        return Results.BadRequest(
            "Moves must be an odd number and at least 3."
        );
    }

    if (moves.Any(string.IsNullOrWhiteSpace) ||
        moves.Any(x => x.Length > 25))
    {
        return Results.BadRequest("Invalid move name.");
    }

    if (moves.Distinct(StringComparer.OrdinalIgnoreCase).Count()
        != moves.Length)
    {
        return Results.BadRequest("Move names must be unique.");
    }

    // Computer chooses its move BEFORE player selection
    int computerMoveIndex =
        RandomNumberGenerator.GetInt32(moves.Length);

    // Generate a secret key
    byte[] secretBytes = RandomNumberGenerator.GetBytes(32);

    string secret = Convert.ToHexString(secretBytes).ToLowerInvariant();

    // Unique round ID
    string roundId = Guid.NewGuid().ToString("N");

    string computerMove = moves[computerMoveIndex];

    // Create HMAC commitment
    string message =
        $"{roundId}:{computerMoveIndex}:{computerMove}";

    byte[] messageBytes = Encoding.UTF8.GetBytes(message);

    byte[] hash = HMACSHA256.HashData(
        secretBytes,
        messageBytes
    );

    string commitment =
        Convert.ToHexString(hash).ToLowerInvariant();

    // Store the round on the server
    rounds[roundId] = new GameRound(
        computerMoveIndex,
        moves,
        secret
    );

    // Send commitment, NOT the computer move or secret
    return Results.Ok(new
    {
        roundId,
        commitment
    });
});

// =====================================
// PLAY THE ROUND
// =====================================

app.MapPost("/api/game/play", (JsonElement request) =>
{
    string roundId =
        request.TryGetProperty("roundId", out var idElement)
            ? idElement.GetString() ?? ""
            : "";

    if (!request.TryGetProperty(
        "playerMoveIndex", out var playerElement) ||
        !playerElement.TryGetInt32(out int playerMoveIndex))
    {
        return Results.BadRequest("Invalid player move.");
    }

    // Find the round
    if (!rounds.TryGetValue(roundId, out var round))
    {
        return Results.BadRequest(
            "Round not found or already played."
        );
    }

    if (playerMoveIndex < 0 ||
        playerMoveIndex >= round.Moves.Length)
    {
        return Results.BadRequest("Invalid move index.");
    }

    // Remove round so it cannot be played twice
    if (!rounds.TryRemove(roundId, out round))
    {
        return Results.BadRequest(
            "This round has already been played."
        );
    }

    // Reveal computer move and secret
    return Results.Ok(new
    {
        computerMoveIndex = round.ComputerMoveIndex,
        secret = round.Secret
    });
});

// =====================================
// HOME PAGE
// =====================================

app.MapGet("/health", () =>
{
    return Results.Ok(new
    {
        status = "RPS Arena server is running!"
    });
});

app.Run();

// Store round information
record GameRound(
    int ComputerMoveIndex,
    string[] Moves,
    string Secret
);
