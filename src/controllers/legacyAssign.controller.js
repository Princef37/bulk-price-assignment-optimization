import asyncHandler from "../middleware/asyncHandler.js";
import mongoose from "mongoose";
import { testSchema } from "../models/Test.model.js";
import addPannel from "../models/AddPannel.model.js";
import Package from "../models/Package.model.js";
import User from "../models/User.model.js";

const assignTestPrice = asyncHandler(async (req, res) => {
  try {
    const { items } = req.body;
    let successCount = 0;
    let failedItems = [];
    let testSuccess = 0,
      panelSuccess = 0,
      packageSuccess = 0;
    let newId;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ message: "Invalid input. Items array is required." });
    }

    for (let item of items) {
      try {
        const {
          testId,
          price,
          commissionRate,
          finalPrice,
          franchiseeId,
          assignedBy,
        } = item;
        
        newId = franchiseeId;
        // ID validation
        if (!testId || !mongoose.Types.ObjectId.isValid(testId)) {
          throw new Error(`Invalid testId format: ${testId}`);
        }

        // Check price
        if (price === undefined || price === null || price === "") {
          throw new Error(`Price is missing or invalid for item: ${testId}`);
        }

        // Check other required fields
        if (!franchiseeId || !assignedBy) {
          throw new Error(`Missing required fields for item: ${testId}`);
        }

        // First find which model the item belongs to
        let document = null;
        let documentType = "";
        let updated = false;

        // Try finding in test schema (most items are tests)
        document = await testSchema.findById(testId);
        if (document) {
          documentType = "test";

          // Create the price entry
          const priceEntry = {
            userId: franchiseeId,
            assignedBy: assignedBy,
            price: Number(price),
            commission: Number(commissionRate || 0),
            assignedAt: new Date(),
          };

          // Initialize assignedPrices array if it doesn't exist
          if (!document.assignedPrices) {
            document.assignedPrices = [];
          }

          // Find existing entry or add new
          const existingIndex = document.assignedPrices.findIndex(
            (entry) =>
              entry.userId &&
              entry.userId.toString() === franchiseeId.toString()
          );

          if (existingIndex !== -1) {
            // Update existing entry
            document.assignedPrices[existingIndex] = {
              ...document.assignedPrices[existingIndex],
              ...priceEntry,
            };
          } else {
            // Add new entry
            document.assignedPrices.push(priceEntry);
          }

          try {
            // Use findOneAndUpdate instead of save to avoid full validation
            const result = await testSchema.findOneAndUpdate(
              { _id: testId },
              { $set: { assignedPrices: document.assignedPrices } },
              { new: true }
            );

            if (result) {
              updated = true;
              testSuccess++;
            }
          } catch (updateErr) {
            console.error(
              `Error updating test document (${testId}):`,
              updateErr
            );
            throw updateErr;
          }
        } else {
          // Check in panel schema
          document = await addPannel.findById(testId);
          if (document) {
            documentType = "panel";

            // Similar logic for panel
            updated = await updatePricesWithoutValidation(addPannel, testId, {
              userId: franchiseeId,
              assignedBy: assignedBy,
              price: Number(price),
              commission: Number(commissionRate || 0),
              assignedAt: new Date(),
            });

            if (updated) panelSuccess++;
          } else {
            // Check in package schema
            document = await Package.findById(testId);
            if (document) {
              documentType = "package";

              // Similar logic for package
              updated = await updatePricesWithoutValidation(Package, testId, {
                userId: franchiseeId,
                assignedBy: assignedBy,
                price: Number(price),
                commission: Number(commissionRate || 0),
                assignedAt: new Date(),
              });

              if (updated) packageSuccess++;
            } else {
              throw new Error(`No document found with ID: ${testId}`);
            }
          }
        }

        if (updated) {
          successCount++;
        } else {
          failedItems.push({
            id: testId,
            type: documentType,
            reason: "Update operation failed",
          });
        }
      } catch (itemError) {
        console.error(`Error processing item:`, itemError);
        failedItems.push({
          id: item.testId || "unknown",
          reason: itemError.message,
        });
      }
    }

    // Log results
    console.log(
      `Total: ${items.length}, Success: ${successCount} (Tests: ${testSuccess}, Panels: ${panelSuccess}, Packages: ${packageSuccess}), Failed: ${failedItems.length}`
    );

    // अगर staff का parentUser है तो उसे भी notify करें
    if (req.user.role === 'staff') {
      await User.findByIdAndUpdate(req.user._id, {
        $push: {
          activities: {
            activityType: "other",
            details: {
              staffId: req.user._id,
              staffName: req.user.fullName,
              action: "Staff assigned prices in bulk",
              franchiseeId: newId,
              totalAssigned: successCount
            },
            reference: {
              model: "BulkPriceAssignment",
              id: franchiseeId
            },
            timestamp: new Date()
          }
        }
      });
    }


    res.status(200).json({
      message: `${successCount} prices assigned successfully (${testSuccess} tests, ${panelSuccess} panels, ${packageSuccess} packages). ${failedItems.length} items failed.`,
      successCount,
      testSuccess,
      panelSuccess,
      packageSuccess,
      failedCount: failedItems.length,
      failedItems: failedItems.slice(0, 10), // Just show first 10 failed items
    });
  } catch (error) {
    console.error("Error during bulk assignment:", error);
    res
      .status(500)
      .json({ message: "Error during bulk assignment", error: error.message });
  }
});

export { assignTestPrice };