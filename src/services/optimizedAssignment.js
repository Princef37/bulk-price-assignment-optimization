import mongoose from "mongoose";
import { testSchema } from "../../../src/models/newTest.model";
import { addPannel } from "../../../src/models/AddPannel.model";
import { Package } from "../../../src/models/Package.model";
import asyncHandler from "express-async-handler";

const assignTestPrice = asyncHandler(async (req, res) => {
    try {
        const { items } = req.body;
        let successCount = 0;
        let testSuccess = 0
        let panelSuccess = 0
        let packageSuccess = 0;
        let test = [];
        let panel = [];
        let packages = [];
        for (let item of items) {
            const {
                type,
                testId,
                price,
                commissionRate,
                finalPrice,
                franchiseeId,
                assignedBy,
            } = item;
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

            if (type == "test") {
                test.push({
                    testId,
                    price,
                    commissionRate,
                    finalPrice,
                    franchiseeId,
                    assignedBy
                })
            } else if (type == "panel") {
                panel.push({
                    testId,
                    price,
                    commissionRate,
                    finalPrice,
                    franchiseeId,
                    assignedBy
                });
            } else if (type == 'package') {
                packages.push({
                    testId,
                    price,
                    commissionRate,
                    finalPrice,
                    franchiseeId,
                    assignedBy
                });
            }
        }
        const bulkTestUpdate = test.map(t => {
            return {
                updateOne: {
                    filter: { _id: t.testId, assignedPrices: { $elemMatch: { userId: t.franchiseeId } } },
                    update: {
                        $set: {
                            "assignedPrices.$.price": Number(t.price),
                            "assignedPrices.$.commission": Number(t.commissionRate),
                        }
                    }
                }
            }
        })
        const bulkTestCreate = test.map(t => {
            return {
                updateOne: {
                    filter: { _id: t.testId, "assignedPrices.userId": { $ne: t.franchiseeId } },
                    update: {
                        $push: {
                            assignedPrices: {
                                userId: new mongoose.Types.ObjectId(t.franchiseeId),
                                assignedBy: new mongoose.Types.ObjectId(t.assignedBy),
                                price: Number(t.price),
                                commission: Number(t.commissionRate),
                                assignedAt: new Date()
                            }

                        }
                    }
                }
            }
        })
        const bulkPanelUpdate = panel.map(p => {
            return {
                updateOne: {
                    filter: { _id: p.testId, "assignedPrices.userId": p.franchiseeId },
                    update: {
                        $set: {
                            "assignedPrices.$.price": Number(p.price),
                            "assignedPrices.$.commission": Number(p.commissionRate),
                        }
                    }
                }
            }
        })
        const bulkPanelCreate = panel.map(p => {
            return {
                updateOne: {
                    filter: { _id: p.testId, "assignedPrices.userId": { $ne: p.franchiseeId } },
                    update: {
                        $push: {
                            assignedPrices: {
                                userId: new mongoose.Types.ObjectId(p.franchiseeId),
                                assignedBy: new mongoose.Types.ObjectId(p.assignedBy),
                                price: Number(p.price),
                                commission: Number(p.commissionRate),
                                assignedAt: new Date()
                            }
                        }
                    }
                }
            }
        })
        const bulkPackageUpdate = packages.map(p => {
            return {
                updateOne: {
                    filter: { _id: p.testId, "assignedPrices.userId": p.franchiseeId },
                    update: {
                        $set: {
                            "assignedPrices.$.price": Number(p.price),
                            "assignedPrices.$.commission": Number(p.commissionRate),
                        }
                    }
                }
            }
        })
        const bulkPackageCreate = packages.map(p => {
            return {
                updateOne: {
                    filter: { _id: p.testId, "assignedPrices.userId": { $ne: p.franchiseeId } },
                    update: {
                        $push: {
                            assignedPrices: {
                                userId: new mongoose.Types.ObjectId(p.franchiseeId),
                                assignedBy: new mongoose.Types.ObjectId(p.assignedBy),
                                price: Number(p.price),
                                commission: Number(p.commissionRate),
                                assignedAt: new Date()
                            }
                        }
                    }
                }
            }
        })
        const startTime = performance.now();
        const [testUpdateReq, testPushReq, panelUpdateReq, panelPushReq, packageUpdateReq, PackagePushReq] = await Promise.all([
            testSchema.bulkWrite(bulkTestUpdate, { ordered: false }),
            testSchema.bulkWrite(bulkTestCreate, { ordered: false }),
            addPannel.bulkWrite(bulkPanelUpdate, { ordered: false }),
            addPannel.bulkWrite(bulkPanelCreate, { ordered: false }),
            Package.bulkWrite(bulkPackageUpdate, { ordered: false }),
            Package.bulkWrite(bulkPackageCreate, { ordered: false })
        ])
        const endTime = performance.now();
        console.log(`total updating time${(endTime - startTime).toFixed(2)}`);

        testSuccess = testPushReq.modifiedCount + testUpdateReq.modifiedCount
        panelSuccess = panelUpdateReq.modifiedCount + panelPushReq.modifiedCount
        packageSuccess = packageUpdateReq.modifiedCount + PackagePushReq.modifiedCount
        successCount = testSuccess + panelSuccess + packageSuccess

        res.status(200).json({
            message: `${successCount} prices assigned successfully (${testSuccess} tests, ${panelSuccess} panels, ${packageSuccess} packages). ${failedItems.length} items failed.`,
            successCount,
            testSuccess,
            panelSuccess,
            packageSuccess,
        });
    } catch (error) {
        console.error("Error during bulk assignment:", error);
        res
            .status(500)
            .json({ message: "Error during bulk assignment", error: error.message });
    }
});

export { assignTestPrice };