using Acme.Orders.Models;

namespace Acme.Orders.Repositories;

public interface IOrderRepository
{
    Order? FindById(string id);
    void Save(Order order);
}
