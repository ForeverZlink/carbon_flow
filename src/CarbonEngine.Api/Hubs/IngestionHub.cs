using Microsoft.AspNetCore.SignalR;

namespace CarbonEngine.Api.Hubs;

public class IngestionHub : Hub
{
    public async Task JoinLoteGroup(string loteId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, loteId);
    }

    public async Task LeaveLoteGroup(string loteId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, loteId);
    }
}