using ClosedXML.Excel;
using HOMSys.Application.DTOs.Tasaf;

namespace HOMSys.Application.Services;

/// <summary>
/// TASAF Budget Dashboard Excel: laid out like the page (/tasaf-dashboard): the note, then "By Sales Group" and
/// "By Account Chain", each with the two-row maroon header (merged group headings), the sales group on its first
/// row only, a TOTAL row and negative amounts in red. Built from the same GetAsync result, so the viewer's scope applies.
/// </summary>
public static class TasafDashboardExcelBuilder
{
    private static readonly XLColor Maroon  = XLColor.FromHtml("#800000");
    private static readonly XLColor SubHead = XLColor.FromHtml("#9B2A2A");
    private static readonly XLColor Border  = XLColor.FromHtml("#AA3333");
    private static readonly XLColor TotalBg = XLColor.FromHtml("#FAF3F3");
    private static readonly XLColor Red     = XLColor.FromHtml("#C62828");
    private const string Money = "#,##0.00;-#,##0.00";

    private static readonly string[] Groups =
        ["TASAF Created", "TASAF Approved", "TASAF Completed (with TPAR)", "TASAF Closed (Actual Spend)"];

    public static byte[] Build(TasafDashboardDto d)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add(d.Year.ToString());

        ws.Cell(1, 1).Value = $"Budget Dashboard {d.Year}";
        ws.Cell(1, 1).Style.Font.SetBold().Font.SetFontSize(14).Font.SetFontColor(Maroon);
        var row = 2;
        if (d.Scope != "full" && !string.IsNullOrEmpty(d.ScopeNote))
        {
            ws.Cell(row, 1).Value = d.ScopeNote;
            ws.Cell(row++, 1).Style.Font.SetBold().Font.SetFontColor(Maroon);
        }
        ws.Cell(row, 1).Value = "Created = all but Draft / Cancelled · Approved = Approved + Completed · Completed = their approved TPARs · " +
                                "Balance = Budget − Approved. LKA is shown by Area. A TASAF with several chains or areas splits its amount evenly.";
        ws.Cell(row, 1).Style.Font.SetFontColor(XLColor.Gray).Font.SetFontSize(9);
        row += 2;

        var full = d.Scope == "full";
        if (full || d.BySalesGroup.Count > 0) row = Section(ws, row, "BY SALES GROUP", d.BySalesGroup, chain: false, d.Year, d.HideBudget) + 2;
        if (full || d.ByChain.Count > 0) Section(ws, row, "BY ACCOUNT CHAIN", d.ByChain, chain: true, d.Year, d.HideBudget);

        ws.Column(1).Width = 26;
        if (ws.LastColumnUsed() is { } last)
            for (var c = 2; c <= last.ColumnNumber(); c++) ws.Column(c).Width = 15;
        ws.Column(2).Width = 24;

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    /// <summary>Writes one table; returns its last row.</summary>
    private static int Section(IXLWorksheet ws, int row, string title, List<TasafDashboardRowDto> rows, bool chain, int year,
        bool hideBudget = false)
    {
        ws.Cell(row, 1).Value = title;
        ws.Cell(row, 1).Style.Font.SetBold().Font.SetFontColor(Maroon);
        row++;

        // ── two-row header ──
        int h1 = row, h2 = row + 1, c = 1;
        void Tall(string text) { ws.Range(h1, c, h2, c).Merge().Value = text; c++; }
        Tall("Sales Group");
        if (chain) Tall("Account Chain");
        Tall("Approved Annual Budget");
        foreach (var g in Groups)
        {
            ws.Range(h1, c, h1, c + 1).Merge().Value = g;
            ws.Cell(h2, c).Value = "No.";
            ws.Cell(h2, c + 1).Value = "Amount";
            c += 2;
        }
        Tall("Balance Budget");
        var lastCol = c - 1;

        var head = ws.Range(h1, 1, h2, lastCol);
        head.Style.Fill.SetBackgroundColor(Maroon).Font.SetFontColor(XLColor.White).Font.SetBold()
            .Alignment.SetHorizontal(XLAlignmentHorizontalValues.Center).Alignment.SetVertical(XLAlignmentVerticalValues.Center)
            .Alignment.SetWrapText(true)
            .Border.SetOutsideBorder(XLBorderStyleValues.Thin).Border.SetInsideBorder(XLBorderStyleValues.Thin)
            .Border.SetOutsideBorderColor(Border).Border.SetInsideBorderColor(Border);
        var first = chain ? 4 : 3;
        ws.Range(h2, first, h2, first + 7).Style.Fill.SetBackgroundColor(SubHead).Font.SetFontSize(9);
        row = h2 + 1;

        // ── rows ──
        if (rows.Count == 0)
        {
            ws.Cell(row, 1).Value = $"Nothing for {year} yet.";
            ws.Cell(row, 1).Style.Font.SetFontColor(XLColor.Gray);
            return row;
        }
        var top = row;
        for (var i = 0; i < rows.Count; i++, row++)
        {
            var r = rows[i];
            if (chain)
            {
                if (i == 0 || rows[i - 1].SalesGroupId != r.SalesGroupId) ws.Cell(row, 1).Value = r.SalesGroup;
                ws.Cell(row, 2).Value = r.Chain ?? "";
            }
            else ws.Cell(row, 1).Value = r.Area is { Length: > 0 } a ? $"{r.SalesGroup} – {a}" : r.SalesGroup;
            ws.Cell(row, 1).Style.Font.SetBold();
            Values(ws, row, first - 2, r.Budget, r.CreatedCount, r.CreatedAmount, r.ApprovedCount, r.ApprovedAmount,
                r.CompletedCount, r.CompletedAmount, r.ClosedCount, r.ClosedAmount, r.Balance);
            if (hideBudget) NoBudget(ws, row, first - 2);
        }
        ws.Range(top, 1, row - 1, lastCol).Style.Border.SetBottomBorder(XLBorderStyleValues.Hair)
            .Border.SetBottomBorderColor(XLColor.LightGray);

        // ── TOTAL ──
        ws.Cell(row, 1).Value = "TOTAL";
        if (chain) ws.Range(row, 1, row, 2).Merge();
        Values(ws, row, first - 2, rows.Sum(x => x.Budget), rows.Sum(x => x.CreatedCount), rows.Sum(x => x.CreatedAmount),
            rows.Sum(x => x.ApprovedCount), rows.Sum(x => x.ApprovedAmount), rows.Sum(x => x.CompletedCount),
            rows.Sum(x => x.CompletedAmount), rows.Sum(x => x.ClosedCount), rows.Sum(x => x.ClosedAmount), rows.Sum(x => x.Balance));
        if (hideBudget) NoBudget(ws, row, first - 2);
        ws.Range(row, 1, row, lastCol).Style.Font.SetBold().Fill.SetBackgroundColor(TotalBg)
            .Border.SetTopBorder(XLBorderStyleValues.Medium).Border.SetTopBorderColor(Maroon);
        return row;
    }

    /// <summary>Branch encoder (BA): the budget is confidential, so Budget and Balance show "—".</summary>
    private static void NoBudget(IXLWorksheet ws, int row, int startCol)
    {
        foreach (var col in new[] { startCol + 1, startCol + 10 })
        {
            ws.Cell(row, col).Value = "—";
            ws.Cell(row, col).Style.Font.SetFontColor(XLColor.Gray).Font.SetBold(false)
                .Alignment.SetHorizontal(XLAlignmentHorizontalValues.Right);
        }
    }

    /// <summary>Budget, then 4 × (No., Amount), then Balance, from column startCol + 1. Negative amounts red, like the page.</summary>
    private static void Values(IXLWorksheet ws, int row, int startCol, decimal budget,
        int cc, decimal ca, int ac, decimal aa, int pc, decimal pa, int xc, decimal xa, decimal balance)
    {
        var col = startCol + 1;
        void M(decimal v)
        {
            var cell = ws.Cell(row, col++);
            cell.Value = v;
            cell.Style.NumberFormat.Format = Money;
            if (v < 0) cell.Style.Font.SetFontColor(Red).Font.SetBold();
        }
        void N(int v) { ws.Cell(row, col).Value = v; ws.Cell(row, col++).Style.Alignment.SetHorizontal(XLAlignmentHorizontalValues.Right); }
        M(budget); N(cc); M(ca); N(ac); M(aa); N(pc); M(pa); N(xc); M(xa); M(balance);
    }
}
