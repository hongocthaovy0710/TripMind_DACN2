package com.travelplanner.user.service;

import com.travelplanner.user.repository.TripDataRepository;
import com.travelplanner.user.repository.TripRepository;
import com.travelplanner.user.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

import static com.travelplanner.user.dto.response.TripResponses.money;

@Service
public class TripToolsService {
    public record Category(long id, String name) {}
    public record Expense(UUID id, long categoryId, String category, String description, String amount,
                          LocalDate spentOn, String notes) {}
    public record Breakdown(String category, String amount, int percent) {}
    public record Spending(List<Category> categories, List<Expense> items, String currencyCode, String budget, String total,
                           String remaining, String overBudget, BigDecimal usedPercent, List<Breakdown> breakdown) {}
    public record PackingItem(UUID id, long categoryId, String category, String name, int quantity, boolean packed) {}
    public record Packing(List<Category> categories, List<PackingItem> items) {}
    private record Budget(String currency, BigDecimal amount) {}

    private final JdbcClient jdbc;
    private final TripRepository trips;
    private final TripDataRepository data;

    public TripToolsService(JdbcClient jdbc, TripRepository trips, TripDataRepository data) {
        this.jdbc = jdbc;
        this.trips = trips;
        this.data = data;
    }

    @Transactional(readOnly = true)
    public Spending spending(UUID owner, UUID trip) {
        scope(owner);
        var budget = jdbc.sql("""
                SELECT currency_code,budget_amount FROM tripmind.trips WHERE id=:trip AND owner_id=:owner AND deleted_at IS NULL
                """).param("trip", trip).param("owner", owner).query((r,n) -> new Budget(r.getString(1),r.getBigDecimal(2)))
                .optional().orElseThrow(TripDataRepository::missing);
        var expenses = jdbc.sql("""
                SELECT e.id,e.category_id,c.name,e.description,e.amount,e.spent_on,e.notes
                FROM tripmind.trip_expenses e JOIN tripmind.expense_categories c ON c.id=e.category_id
                WHERE e.trip_id=:trip ORDER BY e.spent_on DESC,e.created_at DESC,e.id
                """).param("trip", trip).query((r,n) -> new Expense(r.getObject(1,UUID.class), r.getLong(2), r.getString(3),
                r.getString(4), money(r.getBigDecimal(5)), r.getObject(6,LocalDate.class), r.getString(7))).list();
        var total = expenses.stream().map(expense -> new BigDecimal(expense.amount())).reduce(BigDecimal.ZERO, BigDecimal::add);
        var byCategory = new LinkedHashMap<String,BigDecimal>();
        for (var expense : expenses) byCategory.merge(expense.category(),new BigDecimal(expense.amount()),BigDecimal::add);
        var breakdown = byCategory.entrySet().stream().sorted((a,b) -> b.getValue().compareTo(a.getValue()))
                .map(item -> new Breakdown(item.getKey(),money(item.getValue()),percentage(item.getValue(),total).intValue())).toList();
        BigDecimal balance = budget.amount() == null ? null : budget.amount().subtract(total);
        return new Spending(categories("SELECT id,name FROM tripmind.expense_categories WHERE is_active ORDER BY id"),
                expenses, budget.currency(), money(budget.amount()), money(total),
                money(balance == null ? null : balance.max(BigDecimal.ZERO)),
                money(balance == null ? null : balance.negate().max(BigDecimal.ZERO)),
                budget.amount() == null || budget.amount().signum() == 0 ? null : percentage(total,budget.amount()),breakdown);
    }

    private static BigDecimal percentage(BigDecimal amount, BigDecimal total) {
        return amount.movePointRight(2).divide(total,1,RoundingMode.HALF_UP);
    }

    @Transactional
    public Spending saveExpense(UUID owner, UUID trip, UUID item, boolean create, long category, String description,
                                BigDecimal amount, LocalDate date, String notes) {
        lock(owner, trip);
        var query = create ? jdbc.sql("""
                INSERT INTO tripmind.trip_expenses(id,trip_id,category_id,description,amount,spent_on,notes)
                SELECT :item,:trip,c.id,:description,:amount,:date,:notes FROM tripmind.expense_categories c
                WHERE c.id=:category AND c.is_active ON CONFLICT (id) DO NOTHING
                """) : jdbc.sql("""
                UPDATE tripmind.trip_expenses e SET category_id=c.id,description=:description,amount=:amount,
                    spent_on=:date,notes=:notes,updated_at=CURRENT_TIMESTAMP
                FROM tripmind.expense_categories c WHERE e.trip_id=:trip AND e.id=:item AND c.id=:category
                    AND (c.is_active OR e.category_id=c.id)
                """);
        int affected = query.param("item",item).param("trip",trip).param("category",category).param("description",description.strip())
                .param("amount",amount).param("date",date).param("notes",notes == null || notes.isBlank() ? null : notes.strip()).update();
        var result = spending(owner,trip);
        if (affected == 0 && !(create && result.items().stream().anyMatch(row -> row.id().equals(item)))) {
            if (result.items().stream().anyMatch(row -> row.id().equals(item)) || create)
                throw ApiException.validation("Danh mục chi tiêu chưa khả dụng hoặc mã khoản chi đã được dùng.");
            throw TripDataRepository.missing();
        }
        return result;
    }

    @Transactional
    public void removeExpense(UUID owner, UUID trip, UUID item) {
        lock(owner,trip);
        if (jdbc.sql("DELETE FROM tripmind.trip_expenses WHERE trip_id=:trip AND id=:item")
                .param("trip",trip).param("item",item).update() == 0) throw TripDataRepository.missing();
    }

    @Transactional(readOnly = true)
    public Packing packing(UUID owner, UUID trip) {
        scope(owner);
        if (jdbc.sql("SELECT id FROM tripmind.trips WHERE id=:trip AND owner_id=:owner AND deleted_at IS NULL")
                .param("trip",trip).param("owner",owner).query(UUID.class).optional().isEmpty()) throw TripDataRepository.missing();
        var items = jdbc.sql("""
                SELECT p.id,p.category_id,c.name,p.name,p.quantity,p.is_packed
                FROM tripmind.trip_packing_items p JOIN tripmind.packing_categories c ON c.id=p.category_id
                WHERE p.trip_id=:trip ORDER BY p.is_packed,p.category_id,p.created_at,p.id
                """).param("trip",trip).query((r,n) -> new PackingItem(r.getObject(1,UUID.class),r.getLong(2),r.getString(3),
                r.getString(4),r.getInt(5),r.getBoolean(6))).list();
        return new Packing(categories("SELECT id,name FROM tripmind.packing_categories WHERE is_active ORDER BY id"),items);
    }

    @Transactional
    public Packing addPacking(UUID owner, UUID trip, UUID item, long category, String name, int quantity) {
        lock(owner,trip);
        int affected = jdbc.sql("""
                INSERT INTO tripmind.trip_packing_items(id,trip_id,category_id,name,quantity)
                SELECT :item,:trip,c.id,:name,:quantity FROM tripmind.packing_categories c
                WHERE c.id=:category AND c.is_active ON CONFLICT DO NOTHING
                """).param("item",item).param("trip",trip).param("category",category).param("name",name.strip())
                .param("quantity",quantity).update();
        var result = packing(owner,trip);
        if (affected == 0 && result.items().stream().noneMatch(row -> row.id().equals(item)))
            throw ApiException.validation("Món đồ đã có trong danh sách hoặc danh mục chưa khả dụng.");
        return result;
    }

    @Transactional
    public Packing setPacked(UUID owner, UUID trip, UUID item, boolean packed) {
        lock(owner,trip);
        if (jdbc.sql("UPDATE tripmind.trip_packing_items SET is_packed=:packed,updated_at=CURRENT_TIMESTAMP WHERE trip_id=:trip AND id=:item")
                .param("trip",trip).param("item",item).param("packed",packed).update() == 0) throw TripDataRepository.missing();
        return packing(owner,trip);
    }

    @Transactional
    public void removePacking(UUID owner, UUID trip, UUID item) {
        lock(owner,trip);
        if (jdbc.sql("DELETE FROM tripmind.trip_packing_items WHERE trip_id=:trip AND id=:item")
                .param("trip",trip).param("item",item).update() == 0) throw TripDataRepository.missing();
    }

    private List<Category> categories(String sql) {
        return jdbc.sql(sql).query((r,n) -> new Category(r.getLong(1),r.getString(2))).list();
    }

    private void lock(UUID owner, UUID trip) {
        trips.lockOwned(trip,owner).orElseThrow(TripDataRepository::missing);
        scope(owner);
    }

    private void scope(UUID owner) {
        if (!data.tripToolsAvailable()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "TRIP_TOOLS_SCHEMA_PENDING",
                "Chi tiêu và danh sách hành lý đang chờ cập nhật cơ sở dữ liệu.");
        jdbc.sql("SELECT set_config('tripmind.account_id',:owner,true)").param("owner",owner.toString()).query(String.class).single();
    }
}
