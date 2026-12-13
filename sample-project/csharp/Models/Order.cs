namespace Acme.Orders.Models;

public enum OrderStatus
{
    Draft,
    Submitted,
    Fulfilled,
    Cancelled
}

public record OrderItem(string Sku, int Quantity, decimal UnitPrice);

public class Order
{
    public string Id { get; }
    public OrderStatus Status { get; private set; }
    public List<OrderItem> Items { get; } = new();

    public Order(string id)
    {
        Id = id;
        Status = OrderStatus.Draft;
    }

    public decimal CalculateTotal()
    {
        decimal total = 0;
        foreach (var item in Items)
        {
            total += item.Quantity * item.UnitPrice;
        }
        return total;
    }

    public void Submit()
    {
        Status = OrderStatus.Submitted;
    }
}
