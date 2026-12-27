/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A refusal in a sentence for the operator. SwanEndpoints answers it as { problem } with this status.
 * SRP/DRY check: Pass - the standard layout's endpoints answer { error }; the Swan contract asks for { problem }.
 */
namespace MrGoose.Backend.Services.Swan;

public sealed class SwanProblem(string message, int status = StatusCodes.Status400BadRequest) : Exception(message)
{
    public int Status { get; } = status;
}
