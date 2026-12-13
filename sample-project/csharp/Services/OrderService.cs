using Acme.Orders.Models;
using Acme.Orders.Repositories;

namespace Acme.Orders.Services;

public class OrderService
{
    private readonly IOrderRepository _repository;

    public OrderService(IOrderRepository repository)
    {
        _repository = repository;
    }

    public Order PlaceOrder(string orderId, OrderItem firstItem)
    {
        var order = new Order(orderId);
        order.Items.Add(firstItem);
        order.Submit();
        _repository.Save(order);
        return order;
    }

    public decimal GetOrderTotal(string orderId)
    {
        var existing = _repository.FindById(orderId);
        return existing is null ? 0m : existing.CalculateTotal();
    }
}
