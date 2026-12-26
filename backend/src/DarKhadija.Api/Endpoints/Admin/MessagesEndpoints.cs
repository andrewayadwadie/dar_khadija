using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Contact.Admin;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>The inbox of the contact page (014, US2). Nobody here edits or deletes what a shopper wrote.</summary>
internal sealed class MessagesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var messages = api.MapAdminGroup("/messages").WithTags("Messages").RequirePermission(Permissions.MessagesRead);

        messages.MapPost("/search", async (SearchMessages body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(body, token)).ToHttpResult())
            .WithName("searchMessages")
            .WithSummary("Messages newest first, by status, topic, phone, order number or name; all but spam unless it is asked for")
            .WithDescription("A read, but a POST so that names and phones are never part of an address.")
            .Produces<PagedList<AdminMessageRow>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        messages.MapGet("/counts", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new CountMessages(), token)).ToHttpResult())
            .WithName("countMessages")
            .WithSummary("How many messages each status has, and whether their emails are not getting through")
            .Produces<MessageCounts>();

        messages.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetMessage(id), token)).ToHttpResult())
            .WithName("getMessage")
            .WithSummary("One message with its order, note and email; it does not count as reading it")
            .Produces<AdminMessageView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        messages.MapPost("/{id:int}/read", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new MarkMessageRead(id), token)).ToHttpResult())
            .WithName("markMessageRead")
            .WithSummary("Notes that somebody opened the message; a second time changes nothing")
            .Produces<AdminMessageView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        messages.MapPost("/{id:int}/take", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new TakeMessage(id), token)).ToHttpResult())
            .RequirePermission(Permissions.MessagesWrite)
            .WithName("takeMessage")
            .WithSummary("Takes a new message; any other one stays as it is (409 CONCURRENCY_CONFLICT)")
            .WithDescription("Sent together with opening WhatsApp. The answer names who has the message now. Of two who take it at the same moment the second gets a 409.")
            .Produces<AdminMessageView>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        messages.MapPut("/{id:int}/status", async (int id, SetMessageStatusBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.MessagesWrite)
            .WithName("setMessageStatus")
            .WithSummary("Changes the status of a message; spam can only become new again (409 MESSAGE_IS_SPAM, CONCURRENCY_CONFLICT)")
            .Produces<AdminMessageView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        messages.MapPut("/{id:int}/note", async (int id, SaveMessageNoteBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.MessagesWrite)
            .WithName("saveMessageNote")
            .WithSummary("Saves a note of the staff on a message; empty takes it away (409 CONCURRENCY_CONFLICT)")
            .Produces<AdminMessageView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}
