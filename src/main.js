/**
 * Функция для расчета выручки
 * @param purchase запись о покупке
 * @param _product карточка товара
 * @returns {number}
 */
function calculateSimpleRevenue(purchase, _product) {
    // Извлекаем размер скидки в процентах, цену продажи и количество из позиции чека
    const { discount, sale_price, quantity } = purchase;

    // Переводим скидку из процентов в десятичную дробь
    const discountRate = discount / 100;

    // Считаем полную стоимость позиции до применения скидки
    const fullPrice = sale_price * quantity;

    // Вычисляем итоговую выручку: умножаем полную стоимость на долю, которую заплатил покупатель (1 - скидка)
    return fullPrice * (1 - discountRate);
}

/**
 * Функция для расчета бонусов
 * @param index порядковый номер в отсортированном массиве
 * @param total общее число продавцов
 * @param seller карточка продавца
 * @returns {number}
 */
function calculateBonusByProfit(index, total, seller) {
    // Извлекаем прибыль  из объекта карточки продавца с помощью деструктуризации
    const { profit } = seller;

    // Если продавец на 1-м месте начисляем максимальный бонус — 15% от прибыли
    if (index === 0) {
        return profit * 0.15;
    }
        // Если продавец на 2-м или 3-м месте начисляем бонус — 10% от прибыли
    else if (index === 1 || index === 2) {
        return profit * 0.10;
    }
        // Если продавец на последнем месте бонус не начисляется — возвращаем 0
    else if (index === total - 1) {
        return 0;
    }
    // Для всех остальных продавцов в середине списка базовый бонус — 5% от прибыли
    else {
        return profit * 0.05;
    }
}

/**
 * Функция для анализа данных продаж
 * @param data
 * @param options
 * @returns {{revenue, top_products, bonus, name, sales_count, profit, seller_id}[]}
 */
function analyzeSalesData(data, options) {
    // @TODO: Проверка входных данных
    // Проверяем, что data передан и является объектом,
    // массивы продавцов, товаров и чеков существуют, являются массивами и не пустые
    if (!data
        || !Array.isArray(data.sellers)
        || !Array.isArray(data.products)
        || !Array.isArray(data.purchase_records)
        || data.sellers.length === 0
        || data.products.length === 0
        || data.purchase_records.length === 0
    ) {
        throw new Error('Некорректные входные данные');
    }

    // @TODO: Проверка наличия опций
    // Проверяем, что объект options передан и является объектом
    if (!options || typeof options !== 'object') {
        throw new Error('Не переданы опции');
    }

    // Извлекаем функции расчёта из объекта options
    const { calculateRevenue, calculateBonus } = options;

    // Проверяем что обе переменные определены и являются функциями
    if (!calculateRevenue || !calculateBonus || typeof calculateRevenue !== 'function' || typeof calculateBonus !== 'function') {
        throw new Error('В опциях не переданы функции для расчёта');
    }

    // @TODO: Подготовка промежуточных данных для сбора статистики
    // Создаём массив объектов-счётчиков для каждого продавца с начальными нулевыми показателями
    const sellerStats = data.sellers.map(seller => ({
        id: seller.id,
        name: `${seller.first_name} ${seller.last_name}`,
        revenue: 0,
        profit: 0,
        sales_count: 0,
        products_sold: {}
    }));

    // @TODO: Индексация продавцов и товаров для быстрого доступа
    // Создаём список продавцов для поиска по id
    const sellerIndex = Object.fromEntries(sellerStats.map(item => [item.id, item]));

    // Создаём словарь товаров вида { 'SKU_001': { name: '...', purchase_price: ..., ... }, ... } для быстрого поиска по sku
    const productIndex = Object.fromEntries(data.products.map(item => [item.sku, item]));

    // @TODO: Расчет выручки и прибыли для каждого продавца
    // Перебираем каждый чек из массива записей о покупках
    data.purchase_records.forEach(record => {
        // Находим карточку статистики продавца
        const seller = sellerIndex[record.seller_id];

        // Увеличиваем счётчик количества продаж  продавца на 1
        seller.sales_count += 1;

        // Увеличиваем общую выручку продавца на сумму чека
        seller.revenue += record.total_amount;

        // Перебираем все позиции текущего чека
        record.items.forEach(item => {
            // Находим карточку товара в каталоге по его артикулу
            const product = productIndex[item.sku];

            // Считаем себестоимость проданной позиции
            const cost = product.purchase_price * item.quantity;

            // Считаем выручку с конкретной позиции через переданную в опциях функцию
            const revenue = calculateRevenue(item, product);

            // Считаем прибыль от позиции и прибавляем к прибыли продавца
            const profit = revenue - cost;
            seller.profit += profit;

            // Учитываем количество проданных единиц товара для формирования будущего топа
            if (!seller.products_sold[item.sku]) {
                seller.products_sold[item.sku] = 0;
            }
            seller.products_sold[item.sku] += item.quantity;
        });
    });

    // @TODO: Сортировка продавцов по прибыли
    // Сортируем массив статистики продавцов по убыванию прибыли
    sellerStats.sort((a, b) => b.profit - a.profit);

    // @TODO: Назначение премий на основе ранжирования
    // Проходим по отсортированному массиву продавцов, чтобы начислить бонусы и собрать топ-10 товаров
    sellerStats.forEach((seller, index) => {
        // Рассчитываем бонус продавца с помощью функции, переданной в опциях
        // Передаём позицию в рейтинге, общее число продавцов (sellerStats.length) и объект продавца
        seller.bonus = calculateBonus(index, sellerStats.length, seller);

        // Формируем топ 10 самых продаваемых товаров продавца
        seller.top_products = Object.entries(seller.products_sold)
            .map(([sku, quantity]) => ({ sku, quantity }))
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 10);
    });

    // @TODO: Подготовка итоговой коллекции с нужными полями
    // Формируем и возвращаем итоговый массив объектов
    return sellerStats.map(seller => ({
        seller_id: seller.id, // Идентификатор продавца
        name: seller.name, // Имя и фамилия продавца
        revenue: +seller.revenue.toFixed(2), // Общая выручка с округлением
        profit: +seller.profit.toFixed(2), // Прибыль с округлением
        sales_count: seller.sales_count, // Количество чеков
        top_products: seller.top_products, // Массив из топ 10 проданных товаров
        bonus: +seller.bonus.toFixed(2) // Итоговый бонус с округлением
    }));
}
